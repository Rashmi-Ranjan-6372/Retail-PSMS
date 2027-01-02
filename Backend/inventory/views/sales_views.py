import base64
import subprocess

from config.pagination import paginate
from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings
from django.core import signing
from django.utils import timezone
from django.utils.crypto import salted_hmac

from PIL import Image
from django.db import transaction
from django.core.exceptions import ValidationError as DjangoValidationError
from django.shortcuts import get_object_or_404, render

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.exceptions import (
    PermissionDenied,
    ValidationError,
)

from inventory.services.invoice_ocr_service import (
    invoice_pages,
    read_handwriting,
    read_printed_page,
)
from inventory.models.sales_models import Sales
from racks.picking import add_sale_picks
from inventory.serializers.sales_serializers import CheckoutInput, SalesSerializer
from inventory.services.sales_service import create_sale, previous_dues

from accounts.permissions import IsAdminOrStaff, is_admin
from inventory.views.sale_settlements_views import collect_payment
from inventory.access import check_inventory_write
from inventory.models import InvoiceScan, Receipt
from inventory.views.purchases_views import permitted_scan_branches, start_phone_scan
from masters.models import Customer, RetailerCustomer, Product
from accounts.views import create_audit_log, logo_data_url
from django.db.models import Q
from branches.mixins import BranchFilterMixin
from branches.models import Branch


def add_payment_methods(sales, rows):
    by_invoice = {}
    for sale, row in zip(sales, rows):
        row["payment_methods"] = []
        exchange = getattr(sale, "exchange_return", None)
        if exchange and exchange.exchange_credit:
            row["payment_methods"].append("EXCHANGE")
            row["collected_amount"] = sale.paid_amount - exchange.exchange_credit
        if sale.customer_id:
            key = (sale.retailer_id, sale.branch_id, sale.customer_id, sale.invoice_no)
            by_invoice[key] = row["payment_methods"]
        elif sale.paid_amount:
            parts = (sale.remarks or "").split(" · ")
            if parts[0] == "Walk-in":
                row["payment_methods"].extend(parts[1:2])

    if not by_invoice:
        return
    payments = Receipt.objects.filter(
        reference_no__in=[key[3] for key in by_invoice],
        paid_amount__gt=0,
    ).values_list(
        "retailer_id", "branch_id", "customer_id", "reference_no", "payment_method"
    )
    for retailer, branch, customer, number, method in payments:
        methods = by_invoice.get((retailer, branch, customer, number))
        if methods is not None and method not in methods:
            methods.append(method)


# =====================================================
# SALES BASE VIEW
# =====================================================


class SalesBaseView(BranchFilterMixin, APIView):

    # =================================================
    # BASE QUERYSET
    # =================================================

    def get_base_queryset(self):

        return (
            Sales.objects.select_related(
                "exchange_return",
                "retailer",
                "branch",
                "customer",
                "created_by",
            )
            .filter(is_deleted=False)
            .prefetch_related("items__product", "items__batch", "sales_returns")
        )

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

        if self.is_super_admin():

            branch_id = request.data.get("branch")

            if not branch_id:

                raise ValidationError(
                    {"branch": "Branch is required to create a sale."}
                )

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
# PRESCRIPTION REVIEW
# =====================================================


def prescription_vision(request):
    enabled = request.data.get("use_vision") in (True, "true")
    if enabled and not settings.OPENAI_API_KEY.strip():
        raise ValidationError(
            {
                "detail": "Handwriting recognition is not configured. Enter medicines manually."
            }
        )
    return enabled


def read_prescription(files, use_vision=False):
    try:
        pages = invoice_pages(files)
        if use_vision:
            if not settings.OPENAI_API_KEY.strip():
                raise ValidationError(
                    {"detail": "Handwriting recognition is unavailable."}
                )
            try:
                return read_handwriting(pages)
            except (OSError, ValueError, KeyError, TypeError, AttributeError):
                raise ValidationError(
                    {
                        "detail": "Could not read handwriting. Check the original and enter medicines manually."
                    }
                ) from None
        text = "\n".join(read_printed_page(page) for page in pages).strip()
    except (
        OSError,
        ValueError,
        subprocess.SubprocessError,
        Image.DecompressionBombError,
    ):
        raise ValidationError(
            {
                "detail": "Could not read the prescription. Use clear, upright images or a PDF, up to five pages and 15 MB."
            }
        ) from None
    if not text:
        raise ValidationError(
            {
                "detail": "No printed text found. Try a clearer image or enter products manually."
            }
        )
    return text


def prescription_result(branch, text, use_vision):
    products = Product.objects.filter(
        retailer_id=branch.retailer_id,
        deleted_at__isnull=True,
        is_active=True,
    )
    return {
        "text": text,
        "use_vision": use_vision,
        "products": [
            {
                "id": product.pk,
                "name": str(product),
            }
            for product in products
        ],
    }


def scan_cipher(scan_id):
    key = salted_hmac("prescription-handoff", str(scan_id), algorithm="sha256").digest()
    return Fernet(base64.urlsafe_b64encode(key))


class PrescriptionScanView(SalesBaseView):
    permission_classes = [IsAuthenticated, IsAdminOrStaff]

    def get(self, request):
        return Response({"vision_available": bool(settings.OPENAI_API_KEY.strip())})

    def scan_branch(self, request):
        self.check_write_access()
        branch = self.get_create_branch(request)
        if str(branch.pk) != str(request.data.get("branch")):
            raise PermissionDenied("Select your assigned branch.")
        return branch

    def post(self, request):
        branch = self.scan_branch(request)
        use_vision = prescription_vision(request)
        text = read_prescription(request.FILES.getlist("pages"), use_vision)
        return Response(
            prescription_result(branch, text, use_vision),
            headers={"Cache-Control": "no-store"},
        )


class PrescriptionPhoneView(PrescriptionScanView):
    def post(self, request, scan_id=None):
        if scan_id is not None:
            return Response(status=405)
        branch = self.scan_branch(request)
        return start_phone_scan(
            request, branch, prescription_vision(request), prescription=True
        )

    def get(self, request, scan_id=None):
        scan = get_object_or_404(
            InvoiceScan.objects.select_related("branch"),
            pk=scan_id,
            requested_by=request.user,
            branch__in=permitted_scan_branches(request.user),
            result__prescription=True,
            expires_at__gt=timezone.now(),
        )
        result = None
        if scan.result.get("error"):
            result = {"error": scan.result["error"]}
        elif scan.result.get("encrypted"):
            try:
                text = (
                    scan_cipher(scan.pk)
                    .decrypt(scan.result["encrypted"].encode(), ttl=600)
                    .decode()
                )
            except InvalidToken:
                return Response(status=410)
            result = prescription_result(scan.branch, text, scan.use_vision)
        return Response(
            {"result": result, "processing": scan.claimed},
            headers={"Cache-Control": "no-store"},
        )

    def delete(self, request, scan_id=None):
        InvoiceScan.objects.filter(
            pk=scan_id,
            requested_by=request.user,
            result__prescription=True,
        ).delete()
        return Response(status=204)


class PrescriptionUploadView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return render(request, "inventory/invoice_upload.html", {"prescription": True})

    def post(self, request):
        try:
            scan_id = signing.loads(
                request.headers.get("X-Invoice-Token", ""),
                salt="prescription-upload",
                max_age=600,
            )
        except signing.BadSignature:
            return Response({"detail": "Invalid or expired upload link."}, status=403)
        scans = InvoiceScan.objects.filter(
            pk=scan_id,
            expires_at__gt=timezone.now(),
            result__prescription=True,
        )
        use_vision = scans.values_list("use_vision", flat=True).first()
        if use_vision and request.headers.get("X-Prescription-Vision") != "confirmed":
            return Response(
                {"detail": "Confirm sharing these pages with OpenAI on the phone."},
                status=400,
            )
        if not scans.filter(claimed=False).update(claimed=True):
            return Response(
                {"detail": "This link expired or was already used."}, status=410
            )
        try:
            text = read_prescription(request.FILES.getlist("pages"), use_vision)
        except ValidationError as exc:
            scans.update(
                result={"prescription": True, "error": str(exc.detail["detail"])}
            )
            raise
        encrypted = scan_cipher(scan_id).encrypt(text.encode()).decode()
        if not scans.update(result={"prescription": True, "encrypted": encrypted}):
            return Response(status=410)
        return Response({"success": True})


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
            invoices = self.filter_queryset_by_user(
                Sales.objects.filter(retailer=request.user.retailer)
            )
            return Response({"data": previous_dues(invoices, customer, branch)})

        queryset = self.get_queryset().order_by("-id")
        if request.query_params.get("for_return") == "true":
            queryset = queryset.filter(
                status="COMPLETED", created_at__date__range=Sales.return_date_range()
            )

        queryset, pagination = paginate(request, queryset)
        serializer = SalesSerializer(
            queryset,
            many=True,
        )

        rows = serializer.data
        add_payment_methods(queryset, rows)
        add_sale_picks(rows)
        return Response(
            {
                "success": True,
                "message": "Sales retrieved successfully.",
                **pagination,
                "data": rows,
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
        checkout_id = data.pop("checkout_id", None)
        counter = data.pop("counter")
        if checkout_id:
            # Serialize a retry with the original checkout before allocating stock.
            Branch.objects.select_for_update().get(pk=branch.pk)
            previous = Sales.objects.filter(checkout_id=checkout_id, retailer=retailer,
                                            branch=branch, created_by=user).first()
            if previous:
                return Response({"success": True, "data": SalesSerializer(previous).data})
        customer_id = data.pop("customer", None)
        mobile = data.pop("customer_mobile", None)
        name = data.pop("customer_name", "")
        if customer_id and mobile:
            raise ValidationError(
                "Select an existing customer or enter a new mobile number."
            )
        if name and not mobile:
            raise ValidationError("Enter a mobile number for the new customer.")

        customer = None
        customer_created = False
        if mobile:
            if not is_admin(user):
                raise PermissionDenied("Only admins can create customers.")
            customer, customer_created = Customer.objects.get_or_create(
                retailer=retailer,
                mobile=mobile,
                defaults={"branch": branch, "name": name or f"Customer {mobile[-4:]}"},
            )
            if customer_created:
                link = RetailerCustomer.objects.create(
                    retailer=retailer, branch=branch, customer=customer
                )
                create_audit_log(
                    user=user,
                    action="create",
                    model_name="RetailerCustomer",
                    object_id=link.pk,
                    description="Created customer during checkout",
                    request=request,
                )

            customer_id = customer.pk

        if customer_id:
            customer = (
                Customer.objects.filter(
                    pk=customer_id,
                    retailer=retailer,
                    is_active=True,
                    retailer_links__retailer=retailer,
                    retailer_links__is_active=True,
                )
                .filter(
                    Q(retailer_links__branch=branch) | Q(retailer_links__branch=None)
                )
                .first()
            )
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
            invoices = (
                Sales.objects.select_for_update()
                .filter(
                    retailer=retailer,
                    branch=branch,
                    customer=customer,
                    is_deleted=False,
                    status="COMPLETED",
                    due_amount__gt=0,
                )
                .prefetch_related("sales_returns")
                .order_by("created_at", "pk")
            )
            balances = [
                (row, amount) for row in invoices if (amount := row.outstanding) > 0
            ]
            if preview != [
                {"invoice_no": row.invoice_no, "outstanding": due}
                for row, due in balances
            ]:
                raise ValidationError(
                    "Previous dues changed. Reselect the customer to refresh balances."
                )
            combined_paid = data["paid_amount"]
            for row, due in balances:
                payment = min(due, data["paid_amount"])
                allocations.append((row, payment))
                data["paid_amount"] -= payment
        try:
            sale = create_sale(
                checkout_id=checkout_id,
                counter=counter,
                previous_payment=sum(amount for invoice, amount in allocations),
                retailer=retailer,
                branch=branch,
                customer=customer,
                created_by=user,
                request=request,
                **data,
            )
            if preview:
                sale.combined_paid_at_checkout = combined_paid
                for entry, (invoice, amount) in zip(
                    sale.previous_dues, allocations, strict=True
                ):
                    entry["collected"] = format(amount, ".2f")
                    if amount:
                        collect_payment(
                            invoice,
                            {
                                "paid_amount": amount,
                                "payment_method": method,
                                "remarks": f"Collected with {sale.invoice_no}",
                            },
                            dict(retailer=retailer, branch=branch, created_by=user),
                        )
                sale.save(update_fields=["previous_dues", "combined_paid_at_checkout"])
            if not customer and sale.paid_amount:
                sale.remarks = f"Walk-in · {method}" + (
                    f" · {sale.remarks}" if sale.remarks else ""
                )
                sale.save(update_fields=["remarks"])
            if customer and sale.paid_amount:
                Receipt.objects.create(
                    retailer=retailer,
                    branch=branch,
                    customer=customer,
                    created_by=user,
                    amount=sale.net_amount,
                    paid_amount=sale.paid_amount,
                    payment_method=method,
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
                "customer_created": customer_created,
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

        bill = SalesSerializer(sale).data
        shop = sale.retailer
        branch = sale.branch
        branch_logo = branch.logo if branch else None
        logo = shop.logo or branch_logo
        bill.update(
            retailer_logo=logo.url if logo else None,
            invoice_logo=logo_data_url(branch_logo) or logo_data_url(shop.logo),
            retailer_address=shop.address,
            branch_address=branch.address if branch else None,
            phone=(branch and branch.phone) or shop.mobile,
            gst_number=(branch and branch.gst_number) or shop.gst_number,
            license_number=(branch and branch.license_number) or shop.license_number,
            customer_mobile=sale.customer.mobile if sale.customer else None,
        )
        batches = {item.batch_id: item.batch for item in sale.items.all()}
        for item in bill["items"]:
            batch = batches[item["batch"]]
            item["expiry_date"] = batch.expiry_date
            item["loose_sale_allowed"] = batch.loose_sale_allowed

        exchange = getattr(sale, "exchange_return", None)
        if exchange:
            bill["exchange"] = {
                "original": exchange.sales.invoice_no,
                "return_no": exchange.return_no,
                "value": exchange.total_amount,
                "credit": exchange.exchange_credit,
                "refund": exchange.refund_amount,
                "collected": sale.net_amount - exchange.exchange_credit,
            }
        add_payment_methods([sale], [bill])

        response = Response(
            {"success": True, "message": "Sale retrieved successfully.", "data": bill}
        )
        response["Cache-Control"] = "private, no-store"
        return response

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
