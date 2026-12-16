from django.db import transaction
from django.core.exceptions import ValidationError as DjangoValidationError
from django.shortcuts import get_object_or_404

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import (
    PermissionDenied,
    ValidationError,
)

from inventory.models.sales_models import Sales
from inventory.serializers.sales_serializers import CheckoutInput, SalesSerializer
from inventory.services.sales_service import create_sale, previous_dues

from accounts.permissions import IsAdminOrStaff, is_admin
from inventory.views.sale_settlements import collect_payment
from inventory.access import check_inventory_write
from inventory.models import Receipt
from masters.models import Customer
from django.db.models import Q
from branches.mixins import BranchFilterMixin

# =====================================================
# SALES BASE VIEW
# =====================================================


class SalesBaseView(BranchFilterMixin, APIView):

    # =================================================
    # BASE QUERYSET
    # =================================================

    def get_base_queryset(self):

        return Sales.objects.select_related(
            "retailer",
            "branch",
            "customer",
            "created_by",
        ).filter(is_deleted=False).prefetch_related("items__product", "items__batch", "sales_returns")

    # =================================================
    # FILTER QUERYSET
    # =================================================

    def get_queryset(self):

        queryset = self.get_base_queryset()

        return self.filter_queryset_by_user(queryset)

    # =================================================
    # CHECK PLATFORM OWNER
    # =================================================

    def check_write_access(self):

        # Platform Owner bypasses subscription restrictions
        if self.is_platform_owner():
            return

        retailer = getattr(
            self.request.user,
            "retailer",
            None,
        )

        if not retailer:

            raise PermissionDenied("Retailer account is not associated with this user.")

        check_inventory_write(self.request.user)

    # =================================================
    # GET SALE OBJECT
    # =================================================

    def get_sale(self, pk):

        return get_object_or_404(
            self.get_queryset(),
            pk=pk,
        )

    # =================================================
    # VALIDATE BRANCH
    # =================================================

    def validate_sale_branch(self, user, branch):

        if not self.is_valid_user_branch(user, branch):

            raise PermissionDenied("You cannot create sales for this branch.")

        return branch

    # =================================================
    # GET CREATE BRANCH
    # =================================================

    def get_create_branch(self, request):

        user = request.user

        # Super Admin can select a branch
        if self.is_super_admin():

            branch_id = request.data.get("branch")

            if not branch_id:

                raise ValidationError(
                    {"branch": "Branch is required to create a sale."}
                )

            from branches.models import Branch

            branch = get_object_or_404(
                Branch,
                pk=branch_id,
                retailer_id=user.retailer_id,
                is_active=True,
                deleted_at__isnull=True,
            )

            return self.validate_sale_branch(
                user,
                branch,
            )

        # Other users use their assigned branch
        branch = getattr(
            user,
            "branch",
            None,
        )

        if not branch:

            raise PermissionDenied(
                "A branch must be associated with the user to create a sale."
            )

        return self.validate_sale_branch(
            user,
            branch,
        )


# =====================================================
# SALES LIST + CREATE
# =====================================================


class SalesListCreateView(SalesBaseView):

    permission_classes = [
        IsAuthenticated,
        IsAdminOrStaff,
    ]

    # =================================================
    # GET SALES LIST
    # =================================================

    def get(self, request):

        if "dues_for" in request.query_params:
            customer = request.query_params["dues_for"]
            branch = request.query_params.get("branch", "")
            if not customer.isdecimal() or not branch.isdecimal():
                raise ValidationError("Select a customer and branch.")
            invoices = self.filter_queryset_by_user(Sales.objects.filter(retailer=request.user.retailer))
            return Response({"data": previous_dues(invoices, customer, branch)})

        queryset = self.get_queryset().order_by("-id")

        serializer = SalesSerializer(
            queryset,
            many=True,
        )

        return Response(
            {
                "success": True,
                "message": "Sales retrieved successfully.",
                "data": serializer.data,
            },
            status=status.HTTP_200_OK,
        )

    # =================================================
    # CREATE SALE
    # =================================================

    @transaction.atomic
    def post(self, request):

        self.check_write_access()

        user = request.user

        retailer = getattr(
            user,
            "retailer",
            None,
        )

        if not retailer:

            raise PermissionDenied(
                "A retailer must be associated with the user to create a sale."
            )

        branch = self.get_create_branch(request)

        form = CheckoutInput(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        customer_id = data.pop("customer", None)
        customer = None
        if customer_id:
            customer = Customer.objects.filter(
                pk=customer_id, retailer=retailer, is_active=True,
                retailer_links__retailer=retailer, retailer_links__is_active=True,
            ).filter(Q(retailer_links__branch=branch) | Q(retailer_links__branch=None)).first()
            if not customer:
                raise ValidationError("Select an active customer for this branch.")
        method = data.pop("payment_method")
        preview = data.pop("include_dues", None)
        allocations = []
        if preview:
            if not is_admin(user):
                raise PermissionDenied("Only administrators can collect previous dues.")
            if not customer or data["paid_amount"] < 0:
                raise ValidationError("Select a customer and a valid payment.")
            invoices = Sales.objects.select_for_update().filter(
                retailer=retailer, branch=branch, customer=customer, is_deleted=False,
                status="COMPLETED", due_amount__gt=0,
            ).prefetch_related("sales_returns").order_by("created_at", "pk")
            balances = [(row, amount) for row in invoices if (amount := row.outstanding) > 0]
            if preview != [{"invoice_no": row.invoice_no, "outstanding": due} for row, due in balances]:
                raise ValidationError("Previous dues changed. Reselect the customer to refresh balances.")
            combined_paid = data["paid_amount"]
            for row, due in balances:
                payment = min(due, data["paid_amount"])
                allocations.append((row, payment))
                data["paid_amount"] -= payment
        try:
            sale = create_sale(
                retailer=retailer, branch=branch, customer=customer, created_by=user,
                request=request, **data,
            )
            if preview:
                sale.combined_paid_at_checkout = combined_paid
                for entry, (invoice, amount) in zip(sale.previous_dues, allocations, strict=True):
                    entry["collected"] = format(amount, ".2f")
                    if amount:
                        collect_payment(invoice, {
                            "paid_amount": amount, "payment_method": method,
                            "remarks": f"Collected with {sale.invoice_no}",
                        }, dict(retailer=retailer, branch=branch, created_by=user))
                sale.save(update_fields=["previous_dues", "combined_paid_at_checkout"])
            if not customer and sale.paid_amount:
                sale.remarks = f"Walk-in · {method}" + (f" · {sale.remarks}" if sale.remarks else "")
                sale.save(update_fields=["remarks"])
            if customer and sale.paid_amount:
                Receipt.objects.create(
                    retailer=retailer, branch=branch, customer=customer, created_by=user,
                    amount=sale.net_amount, paid_amount=sale.paid_amount, payment_method=method,
                    reference_no=sale.invoice_no,
                )
        except (
            ValueError,
            DjangoValidationError,
        ) as exc:

            raise ValidationError({"error": str(exc)})

        serializer = SalesSerializer(sale)

        return Response(
            {
                "success": True,
                "message": "Sale created successfully.",
                "data": serializer.data,
            },
            status=status.HTTP_201_CREATED,
        )


# =====================================================
# SALES DETAIL VIEW
# =====================================================


class SalesDetailView(SalesBaseView):

    permission_classes = [
        IsAuthenticated,
        IsAdminOrStaff,
    ]

    # =================================================
    # RETRIEVE SALE
    # =================================================

    def get(self, request, pk):

        sale = self.get_sale(pk)

        serializer = SalesSerializer(sale)

        return Response(
            {
                "success": True,
                "message": "Sale retrieved successfully.",
                "data": serializer.data,
            },
            status=status.HTTP_200_OK,
        )

    # =================================================
    # UPDATE SALE
    # =================================================

    def put(self, request, pk):

        self.get_sale(pk)

        self.check_write_access()

        raise ValidationError(
            "Sales cannot be updated directly after creation. "
            "Use a dedicated sale-editing service that safely "
            "recalculates stock, item totals, discounts, taxes, "
            "and payment balances."
        )

    def patch(self, request, pk):

        self.get_sale(pk)

        self.check_write_access()

        raise ValidationError(
            "Sales cannot be updated directly after creation. "
            "Use a dedicated sale-editing service that safely "
            "recalculates stock, item totals, discounts, taxes, "
            "and payment balances."
        )

    # =================================================
    # DELETE SALE
    # =================================================

    def delete(self, request, pk):

        self.get_sale(pk)

        self.check_write_access()

        raise ValidationError(
            "Sales cannot be deleted directly. "
            "Use a sale cancellation service to restore stock "
            "and reverse the related financial transactions."
        )
