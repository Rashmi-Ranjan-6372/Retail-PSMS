from datetime import timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from config.pagination import paginate
from django.db import IntegrityError, transaction
from django.db.models.deletion import ProtectedError
from django.db.models import Count, F, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import MultiPartParser, FormParser

from .models import Branch
from .serializers import BranchSerializer

from accounts.models import Retailer, User
from accounts.permissions import (
    IsRetailerOwner,
    IsRetailerOwnerOrPlatformOwner,
    is_retailer_owner,
)
from accounts.views import create_audit_log
from expenses.models import Expense
from inventory.models import Sales, SalesReturn, StockBatch
from settings.models import GeneralSetting

from subscriptions.utils import (
    get_subscription,
    validate_branch_subscription,
    check_subscription_write_access,
)

# =========================================================
# COMMON BRANCH ACCESS
# =========================================================


def get_branch_for_user(user, pk=None):

    queryset = Branch.objects.select_related("retailer", "created_by", "deleted_by")

    if user.is_platform_owner:
        pass

    elif is_retailer_owner(user):
        queryset = queryset.filter(retailer=user.retailer)

    elif user.is_admin_user:
        queryset = queryset.filter(retailer=user.retailer, id=user.branch_id)

    else:
        raise PermissionDenied("You do not have permission to access branches.")

    if pk is not None:
        try:
            return queryset.get(pk=pk)
        except Branch.DoesNotExist:
            return None

    return queryset


# =========================================================
# BRANCH CREATE VIEW
# =========================================================


class BranchCreateView(APIView):

    permission_classes = [IsAuthenticated, IsRetailerOwnerOrPlatformOwner]

    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):

        user = request.user

        # PLATFORM OWNER
        if user.is_platform_owner:

            retailer_id = request.data.get("retailer")

            if not retailer_id:
                return Response(
                    {"success": False, "message": "Retailer ID is required."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            try:
                retailer = Retailer.objects.get(pk=retailer_id)

            except Retailer.DoesNotExist:
                return Response(
                    {"success": False, "message": "Retailer not found."},
                    status=status.HTTP_404_NOT_FOUND,
                )

        # RETAILER OWNER
        elif is_retailer_owner(user):

            retailer = user.retailer

        else:
            raise PermissionDenied("You do not have permission to create a branch.")

        serializer = BranchSerializer(data=request.data, context={"request": request})

        if not serializer.is_valid():

            return Response(
                {
                    "success": False,
                    "message": "Branch creation failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            with transaction.atomic():

                retailer = Retailer.objects.select_for_update().get(pk=retailer.pk)
                validate_branch_subscription(retailer)
                branch = serializer.save(retailer=retailer, created_by=user)

        except IntegrityError:
            return Response(
                {
                    "success": False,
                    "message": "Branch could not be created because of a duplicate name or code. Please try again.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        create_audit_log(
            user=user,
            action="create",
            model_name="Branch",
            object_id=branch.id,
            description=f"Branch {branch.name} created",
            request=request,
        )

        return Response(
            {
                "success": True,
                "message": "Branch created successfully.",
                "data": BranchSerializer(branch, context={"request": request}).data,
            },
            status=status.HTTP_201_CREATED,
        )


# =========================================================
# BRANCH LIST VIEW
# =========================================================


class BranchListView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        queryset = get_branch_for_user(request.user)

        queryset = queryset.filter(is_active=True, deleted_at__isnull=True).order_by(
            "name"
        )

        queryset, pagination = paginate(request, queryset, include_count=True)
        serializer = BranchSerializer(queryset, many=True, context={"request": request})

        return Response(
            {"success": True, **pagination, "data": serializer.data},
            status=status.HTTP_200_OK,
        )


# =========================================================
# BRANCH DETAIL VIEW
# =========================================================


class BranchDetailView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):

        branch = get_branch_for_user(request.user, pk)

        if branch is None or branch.deleted_at is not None:
            return Response(
                {"success": False, "message": "Branch not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = BranchSerializer(branch, context={"request": request})

        return Response(
            {"success": True, "data": serializer.data}, status=status.HTTP_200_OK
        )


# =========================================================
# BRANCH UPDATE VIEW
# =========================================================


class BranchUpdateView(APIView):

    permission_classes = [IsAuthenticated, IsRetailerOwnerOrPlatformOwner]

    parser_classes = [MultiPartParser, FormParser]

    def put(self, request, pk):

        return self._update(request, pk, partial=False)

    def patch(self, request, pk):

        return self._update(request, pk, partial=True)

    def _update(self, request, pk, partial=False):

        branch = get_branch_for_user(request.user, pk)

        if branch is None or branch.deleted_at is not None:
            return Response(
                {"success": False, "message": "Branch not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        user = request.user

        if not user.is_platform_owner:
            check_subscription_write_access(branch.retailer)

        serializer = BranchSerializer(
            branch, data=request.data, partial=partial, context={"request": request}
        )

        if not serializer.is_valid():

            return Response(
                {
                    "success": False,
                    "message": "Branch update failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            with transaction.atomic():

                branch = serializer.save(
                    retailer=branch.retailer, created_by=branch.created_by
                )

        except IntegrityError:
            return Response(
                {
                    "success": False,
                    "message": "A branch with this name or code already exists.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        create_audit_log(
            user=user,
            action="update",
            model_name="Branch",
            object_id=branch.id,
            description=f"Branch {branch.name} updated",
            request=request,
        )

        return Response(
            {
                "success": True,
                "message": "Branch updated successfully.",
                "data": BranchSerializer(branch, context={"request": request}).data,
            },
            status=status.HTTP_200_OK,
        )


# =========================================================
# BRANCH SOFT DELETE VIEW
# =========================================================


class BranchSoftDeleteView(APIView):

    permission_classes = [IsAuthenticated, IsRetailerOwnerOrPlatformOwner]

    def patch(self, request, pk):

        branch = get_branch_for_user(request.user, pk)

        if branch is None or branch.deleted_at is not None:
            return Response(
                {"success": False, "message": "Branch not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        user = request.user

        if not user.is_platform_owner:
            check_subscription_write_access(branch.retailer)

        if not branch.is_active:
            return Response(
                {"success": False, "message": "Branch is already inactive."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        branch.soft_delete(user)

        create_audit_log(
            user=user,
            action="update",
            model_name="Branch",
            object_id=branch.id,
            description=f"Branch {branch.name} soft deleted",
            request=request,
        )

        return Response(
            {"success": True, "message": "Branch deactivated successfully."},
            status=status.HTTP_200_OK,
        )


# =========================================================
# BRANCH RESTORE VIEW
# =========================================================


class BranchRestoreView(APIView):

    permission_classes = [IsAuthenticated, IsRetailerOwnerOrPlatformOwner]

    def patch(self, request, pk):

        branch = get_branch_for_user(request.user, pk)

        if branch is None:
            return Response(
                {"success": False, "message": "Branch not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        user = request.user

        if branch.is_active and branch.deleted_at is None:
            return Response(
                {"success": False, "message": "Branch is already active."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            with transaction.atomic():
                if not user.is_platform_owner:
                    retailer = Retailer.objects.select_for_update().get(
                        pk=branch.retailer_id
                    )
                    if branch.deleted_at is not None:
                        validate_branch_subscription(retailer)
                    else:
                        check_subscription_write_access(retailer)
                branch.restore()

        except IntegrityError:
            return Response(
                {
                    "success": False,
                    "message": "Cannot restore this branch. Another active branch already uses the same name or code.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        create_audit_log(
            user=user,
            action="update",
            model_name="Branch",
            object_id=branch.id,
            description=f"Branch {branch.name} restored",
            request=request,
        )

        return Response(
            {
                "success": True,
                "message": "Branch restored successfully.",
                "data": BranchSerializer(branch, context={"request": request}).data,
            },
            status=status.HTTP_200_OK,
        )


# =========================================================
# BRANCH HARD DELETE VIEW
# =========================================================


class BranchHardDeleteView(APIView):

    permission_classes = [IsAuthenticated, IsRetailerOwnerOrPlatformOwner]

    def delete(self, request, pk):

        branch = get_branch_for_user(request.user, pk)

        if branch is None:
            return Response(
                {"success": False, "message": "Branch not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        user = request.user

        if not user.is_platform_owner:
            check_subscription_write_access(branch.retailer)

        branch_name = branch.name
        branch_id = branch.id

        try:
            with transaction.atomic():
                branch.hard_delete()

        except ProtectedError:
            return Response(
                {
                    "success": False,
                    "message": "This branch cannot be permanently deleted because it is linked to existing business records.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        create_audit_log(
            user=user,
            action="delete",
            model_name="Branch",
            object_id=branch_id,
            description=f"Branch {branch_name} permanently deleted",
            request=request,
        )

        return Response(
            {"success": True, "message": "Branch permanently deleted."},
            status=status.HTTP_200_OK,
        )


# =========================================================
# BRANCH STATUS FILTER VIEW
# =========================================================


class BranchStatusFilterView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        status_param = request.query_params.get("status", "active").lower()

        allowed_statuses = ["active", "inactive", "deleted", "all"]

        if status_param not in allowed_statuses:
            return Response(
                {
                    "success": False,
                    "message": "Invalid status. Use active, inactive, deleted or all.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        queryset = get_branch_for_user(request.user)

        if status_param == "active":

            queryset = queryset.filter(is_active=True, deleted_at__isnull=True)

        elif status_param == "inactive":

            queryset = queryset.filter(is_active=False, deleted_at__isnull=True)

        elif status_param == "deleted":

            queryset = queryset.filter(deleted_at__isnull=False)

        # all returns active, inactive and deleted branches.

        queryset = queryset.order_by("name")

        queryset, pagination = paginate(request, queryset, include_count=True)
        serializer = BranchSerializer(queryset, many=True, context={"request": request})

        payload = {
            "success": True,
            "status": status_param,
            **pagination,
            "data": serializer.data,
        }
        if status_param == "all" and is_retailer_owner(request.user):
            subscription = get_subscription(request.user.retailer)
            if subscription:
                payload["max_branches"] = subscription.plan.max_branches

        return Response(payload)


# =====================================================
#                  BRANCH OVERVIEW VIEW
# =====================================================
class BranchOverview(APIView):
    permission_classes = [IsRetailerOwner]

    def get(self, request, pk):
        shop = request.user.retailer
        branch = get_object_or_404(
            Branch, pk=pk, retailer=shop, deleted_at__isnull=True
        )
        scope = {"retailer": shop, "branch": branch}
        settings = (
            GeneralSetting.objects.filter(retailer=shop).first() or GeneralSetting()
        )
        try:
            today = timezone.localdate(timezone=ZoneInfo(settings.timezone))
        except (ZoneInfoNotFoundError, ValueError):
            today = timezone.localdate()

        batches = StockBatch.objects.filter(**scope, product__retailer=shop)
        users = User.objects.filter(
            **scope, is_deleted=False, is_superuser=False
        ).exclude(role="platform_owner")
        sales = Sales.objects.filter(**scope, status="COMPLETED", is_deleted=False)
        returns = SalesReturn.objects.filter(
            **scope, sales__in=sales, status="COMPLETED"
        )
        expenses = Expense.objects.filter(
            **scope, scope="retailer", status__in=["approved", "partially_paid", "paid"]
        )
        tables = {
            "stock": batches.filter(quantity__gt=0)
            .order_by("expiry_date", "pk")
            .values(
                "id",
                "batch_no",
                "quantity",
                "available_qty",
                "reserved_qty",
                "expiry_date",
                "purchase_price",
                "sale_price",
                product_name=F("product__name"),
            ),
            "users": users.order_by("username").values(
                "id", "username", "email", "phone", "role", "is_active"
            ),
            "sales": sales.order_by("-created_at", "-pk").values(
                "id",
                "invoice_no",
                "created_at",
                "net_amount",
                "paid_amount",
                "due_amount",
                "payment_status",
            ),
            "returns": returns.order_by("-created_at", "-pk").values(
                "id",
                "return_no",
                "created_at",
                "total_amount",
                "refund_amount",
                invoice_no=F("sales__invoice_no"),
            ),
            "expenses": expenses.order_by("-expense_date", "-pk").values(
                "id", "expense_number", "title", "expense_date", "status", "amount"
            ),
        }
        section = request.query_params.get("section", "stock")
        if section not in tables:
            raise ValidationError({"section": "Unknown branch section."})
        rows, pagination = paginate(request, tables[section], always=True)
        records = {"rows": list(rows), **pagination, "section": section}
        if request.query_params.get("records_only") == "true":
            return Response(records)

        usable = Q(expiry_date__gte=today)
        inventory = batches.aggregate(
            total=Sum("quantity", default=0),
            available=Sum("available_qty", filter=usable, default=0),
            reserved=Sum("reserved_qty", default=0),
            expired=Sum("quantity", filter=~usable, default=0),
            expiring=Sum(
                "quantity",
                filter=usable & Q(expiry_date__lte=today + timedelta(days=30)),
                default=0,
            ),
            products=Count("product", distinct=True, filter=Q(quantity__gt=0)),
            value=Sum(F("quantity") * F("purchase_price"), default=0),
        )
        inventory["low_stock"] = (
            batches.values("product_id")
            .annotate(units=Sum("available_qty", filter=usable, default=0))
            .filter(units__lte=settings.low_stock_limit)
            .count()
        )
        finance = sales.aggregate(
            invoices=Count("pk"),
            sales=Sum("net_amount", default=0),
            paid=Sum("paid_amount", default=0),
            due=Sum("due_amount", default=0),
        )
        finance["returns"] = returns.aggregate(amount=Sum("total_amount", default=0))[
            "amount"
        ]
        finance["revenue"] = finance["sales"] - finance["returns"]
        finance["expenses"] = expenses.aggregate(total=Sum("amount", default=0))[
            "total"
        ]
        return Response(
            {
                "branch": BranchSerializer(branch, context={"request": request}).data,
                "currency": settings.currency,
                "today": today,
                "threshold": settings.low_stock_limit,
                "inventory": inventory,
                "finance": finance,
                "records": records,
                "users": users.aggregate(
                    total=Count("pk"), active=Count("pk", filter=Q(is_active=True))
                ),
            }
        )
