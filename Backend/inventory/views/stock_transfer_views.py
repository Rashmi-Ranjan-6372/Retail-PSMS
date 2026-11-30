from django.db import transaction
from django.db.models import Q

from rest_framework.generics import (
    ListCreateAPIView,
    RetrieveUpdateDestroyAPIView,
)
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied, ValidationError

from inventory.models.stock_transfer_models import StockTransfer
from inventory.serializers.stock_transfer_serializers import (
    StockTransferSerializer,
)
from inventory.services.stock_service import process_stock_transfer

from accounts.permissions import (
    IsAdminOrStaff,
    is_platform_owner,
)
from subscriptions.utils import check_subscription_write_access

# =====================================================
# STOCK TRANSFER BASE VIEW
# =====================================================


class StockTransferBaseView:

    queryset = StockTransfer.objects.select_related(
        "retailer",
        "branch",
        "from_branch",
        "to_branch",
        "product",
        "batch",
        "created_by",
    )

    def is_platform_owner(self):
        return is_platform_owner(self.request.user)

    def is_retailer_admin(self):

        user = self.request.user

        return (
            user.is_authenticated
            and user.is_active
            and getattr(user, "role", None)
            in [
                "admin",
                "superadmin",
            ]
        )

    def check_write_access(self):

        if self.is_platform_owner():
            return

        retailer = getattr(self.request.user, "retailer", None)

        if not retailer:
            raise PermissionDenied("Retailer account is not associated with this user.")

        check_subscription_write_access(retailer)

    def get_queryset(self):

        user = self.request.user

        queryset = StockTransfer.objects.select_related(
            "retailer",
            "branch",
            "from_branch",
            "to_branch",
            "product",
            "batch",
            "created_by",
        )

        # -------------------------------------------------
        # PLATFORM OWNER
        # -------------------------------------------------

        if self.is_platform_owner():
            return queryset

        # -------------------------------------------------
        # RETAILER VALIDATION
        # -------------------------------------------------

        retailer = getattr(user, "retailer", None)

        if not retailer:
            return queryset.none()

        queryset = queryset.filter(retailer=retailer)

        # -------------------------------------------------
        # RETAILER ADMIN / SUPERADMIN
        # -------------------------------------------------

        if self.is_retailer_admin():
            return queryset

        # -------------------------------------------------
        # BRANCH-LEVEL USERS
        # -------------------------------------------------

        branch = getattr(user, "branch", None)

        if not branch or branch.retailer_id != retailer.id:
            return queryset.none()

        return queryset.filter(Q(from_branch=branch) | Q(to_branch=branch))

    def validate_branch(self, branch, retailer, field_name):

        if not branch:
            raise ValidationError({field_name: "Branch is required."})

        if branch.retailer_id != retailer.id:
            raise ValidationError(
                {field_name: "Selected branch does not belong to this retailer."}
            )

        if not branch.is_active or branch.deleted_at is not None:
            raise ValidationError(
                {
                    field_name: "Stock transfers cannot use an inactive or deleted branch."
                }
            )


# =====================================================
# STOCK TRANSFER LIST + CREATE
# =====================================================


class StockTransferListCreateView(
    StockTransferBaseView,
    ListCreateAPIView,
):

    serializer_class = StockTransferSerializer

    permission_classes = [
        IsAuthenticated,
        IsAdminOrStaff,
    ]

    @transaction.atomic
    def perform_create(self, serializer):

        self.check_write_access()

        user = self.request.user

        # -------------------------------------------------
        # PLATFORM OWNER
        # -------------------------------------------------

        if self.is_platform_owner():

            retailer = serializer.validated_data.get("retailer")

            if not retailer:
                raise ValidationError({"retailer": "Retailer is required."})

        # -------------------------------------------------
        # RETAILER ADMIN / SUPERADMIN / BRANCH USER
        # -------------------------------------------------

        else:

            retailer = getattr(user, "retailer", None)

            if not retailer:
                raise PermissionDenied("A retailer must be associated with the user.")

        # -------------------------------------------------
        # SOURCE AND DESTINATION BRANCHES
        # -------------------------------------------------

        from_branch = serializer.validated_data.get("from_branch")
        to_branch = serializer.validated_data.get("to_branch")

        self.validate_branch(
            from_branch,
            retailer,
            "from_branch",
        )

        self.validate_branch(
            to_branch,
            retailer,
            "to_branch",
        )

        if from_branch.id == to_branch.id:
            raise ValidationError(
                {"to_branch": "Source and destination branches must be different."}
            )

        # -------------------------------------------------
        # BRANCH-LEVEL USER AUTHORIZATION
        # -------------------------------------------------

        if not self.is_platform_owner() and not self.is_retailer_admin():

            user_branch = getattr(user, "branch", None)

            if not user_branch:
                raise PermissionDenied("You are not assigned to an active branch.")

            if user_branch.retailer_id != retailer.id:
                raise PermissionDenied(
                    "Your assigned branch does not belong to your retailer."
                )

            if from_branch.id != user_branch.id:
                raise PermissionDenied(
                    "You can only transfer stock from your assigned branch."
                )

        # -------------------------------------------------
        # SAVE STOCK TRANSFER
        # -------------------------------------------------

        stock_transfer = serializer.save(
            retailer=retailer,
            branch=from_branch,
            created_by=user,
        )

        # -------------------------------------------------
        # PROCESS STOCK TRANSFER
        # -------------------------------------------------

        process_stock_transfer(
            stock_transfer,
            request=self.request,
        )


# =====================================================
# STOCK TRANSFER DETAIL
# =====================================================


class StockTransferDetailView(
    StockTransferBaseView,
    RetrieveUpdateDestroyAPIView,
):

    serializer_class = StockTransferSerializer

    permission_classes = [
        IsAuthenticated,
        IsAdminOrStaff,
    ]

    lookup_field = "pk"

    @transaction.atomic
    def perform_update(self, serializer):

        self.check_write_access()

        raise ValidationError(
            "Stock transfers cannot be updated directly after creation. "
            "Use a transfer cancellation or reversal workflow."
        )

    def perform_destroy(self, instance):

        self.check_write_access()

        raise ValidationError(
            "Stock transfers cannot be deleted directly. "
            "Use a transfer reversal workflow to maintain accurate stock history."
        )
