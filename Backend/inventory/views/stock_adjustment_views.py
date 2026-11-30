from django.db import transaction

from rest_framework.generics import (
    ListCreateAPIView,
    RetrieveUpdateDestroyAPIView,
)
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied, ValidationError

from inventory.models.stock_adjustment_models import StockAdjustment
from inventory.serializers.stock_adjustment_serializers import (
    StockAdjustmentSerializer,
)
from inventory.services.stock_adjustment_service import (
    process_stock_adjustment,
)

from accounts.permissions import (
    IsAdminOrStaff,
    is_platform_owner,
)
from subscriptions.utils import check_subscription_write_access

# =====================================================
# STOCK ADJUSTMENT BASE VIEW
# =====================================================


class StockAdjustmentBaseView:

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

        queryset = StockAdjustment.objects.select_related(
            "retailer",
            "branch",
            "product",
            "batch",
            "created_by",
        )

        if self.is_platform_owner():
            return queryset

        retailer = getattr(user, "retailer", None)

        if not retailer:
            return queryset.none()

        queryset = queryset.filter(retailer=retailer)

        if self.is_retailer_admin():
            return queryset

        branch = getattr(user, "branch", None)

        if not branch or branch.retailer_id != retailer.id:
            return queryset.none()

        return queryset.filter(branch=branch)

    def validate_branch(self, branch, retailer):

        if not branch:
            raise ValidationError(
                {"branch": "Branch is required for stock adjustment."}
            )

        if branch.retailer_id != retailer.id:
            raise ValidationError(
                {"branch": "Selected branch does not belong to this retailer."}
            )

        if not branch.is_active or branch.deleted_at is not None:
            raise ValidationError(
                {
                    "branch": "Stock adjustment cannot be created for an inactive or deleted branch."
                }
            )


# =====================================================
# STOCK ADJUSTMENT LIST + CREATE
# =====================================================


class StockAdjustmentListCreateView(
    StockAdjustmentBaseView,
    ListCreateAPIView,
):

    serializer_class = StockAdjustmentSerializer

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
            branch = serializer.validated_data.get("branch")

            if not retailer:
                raise ValidationError({"retailer": "Retailer is required."})

            self.validate_branch(branch, retailer)

        # -------------------------------------------------
        # RETAILER ADMIN / SUPERADMIN
        # -------------------------------------------------

        elif self.is_retailer_admin():

            retailer = getattr(user, "retailer", None)

            if not retailer:
                raise PermissionDenied(
                    "Retailer account is not associated with this user."
                )

            branch = serializer.validated_data.get("branch")

            self.validate_branch(branch, retailer)

        # -------------------------------------------------
        # BRANCH-LEVEL USERS
        # -------------------------------------------------

        else:

            retailer = getattr(user, "retailer", None)
            branch = getattr(user, "branch", None)

            if not retailer:
                raise PermissionDenied(
                    "Retailer account is not associated with this user."
                )

            if not branch:
                raise PermissionDenied("You are not assigned to an active branch.")

            self.validate_branch(branch, retailer)

            submitted_branch = serializer.validated_data.get("branch")

            if submitted_branch and submitted_branch.id != branch.id:
                raise PermissionDenied(
                    "You can only create stock adjustments for your assigned branch."
                )

        # -------------------------------------------------
        # SAVE AND PROCESS ADJUSTMENT
        # -------------------------------------------------

        adjustment = serializer.save(
            retailer=retailer,
            branch=branch,
            created_by=user,
        )

        process_stock_adjustment(
            adjustment,
            request=self.request,
        )


# =====================================================
# STOCK ADJUSTMENT DETAIL
# =====================================================


class StockAdjustmentDetailView(
    StockAdjustmentBaseView,
    RetrieveUpdateDestroyAPIView,
):

    serializer_class = StockAdjustmentSerializer

    permission_classes = [
        IsAuthenticated,
        IsAdminOrStaff,
    ]

    lookup_field = "pk"

    @transaction.atomic
    def perform_update(self, serializer):

        self.check_write_access()

        raise ValidationError(
            "Stock adjustments cannot be edited directly after creation. "
            "Create a reversal adjustment and then create a new adjustment."
        )

    def perform_destroy(self, instance):

        self.check_write_access()

        raise ValidationError(
            "Stock adjustments cannot be deleted directly. "
            "Create a reversal adjustment to maintain accurate stock history."
        )
