from django.db import transaction
from racks.picking import with_pick_locations

from rest_framework.generics import (
    ListCreateAPIView,
    RetrieveUpdateDestroyAPIView,
)
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied, ValidationError

from inventory.models.stock_batch_models import StockBatch
from inventory.serializers.stock_batch_serializers import StockBatchSerializer

from accounts.permissions import (
    IsSameRetailerAndBranch,
    is_platform_owner,
)
from inventory.access import check_inventory_write
from inventory.utils.expiry_checker import sellable_batches
from branches.mixins import BranchFilterMixin

# =====================================================
# STOCK BATCH BASE VIEW
# =====================================================


class StockBatchBaseView(BranchFilterMixin):

    queryset = StockBatch.objects.select_related(
        "retailer",
        "branch",
        "product",
        "supplier",
        "created_by",
    )

    def is_platform_owner(self):
        return is_platform_owner(self.request.user)

    def is_retailer_admin(self):
        return (
            self.request.user.is_authenticated
            and getattr(self.request.user, "is_active", False)
            and getattr(self.request.user, "role", None)
            in [
                "admin",
                "superadmin",
            ]
        )

    def check_write_access(self):
        if not self.is_platform_owner():
            check_inventory_write(self.request.user)

    def validate_branch(self, branch, retailer):

        if not branch:
            raise ValidationError({"branch": "A branch is required for a stock batch."})

        if branch.retailer_id != retailer.id:
            raise ValidationError(
                {"branch": "Selected branch does not belong to this retailer."}
            )

        if not branch.is_active or branch.deleted_at is not None:
            raise ValidationError(
                {
                    "branch": "Stock batches cannot be created for an inactive or deleted branch."
                }
            )


# =====================================================
# STOCK BATCH LIST + CREATE
# =====================================================


class StockBatchListCreateView(
    StockBatchBaseView,
    ListCreateAPIView,
):

    serializer_class = StockBatchSerializer

    permission_classes = [
        IsAuthenticated,
        IsSameRetailerAndBranch,
    ]

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.query_params.get("sellable") == "true":
            return with_pick_locations(sellable_batches(queryset))
        return queryset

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
                    "You can only create stock batches for your assigned branch."
                )

        # -------------------------------------------------
        # SAVE STOCK BATCH
        # -------------------------------------------------

        serializer.save(
            retailer=retailer,
            branch=branch,
            created_by=user,
        )


# =====================================================
# STOCK BATCH DETAIL
# =====================================================


class StockBatchDetailView(
    StockBatchBaseView,
    RetrieveUpdateDestroyAPIView,
):

    serializer_class = StockBatchSerializer

    permission_classes = [
        IsAuthenticated,
        IsSameRetailerAndBranch,
    ]

    lookup_field = "pk"

    @transaction.atomic
    def perform_update(self, serializer):

        self.check_write_access()

        protected_fields = [
            "retailer",
            "branch",
            "product",
            "quantity",
            "available_qty",
            "reserved_qty",
            "created_by",
        ]

        for field in protected_fields:

            if field in serializer.validated_data:

                raise ValidationError(
                    {
                        field: (
                            f"{field} cannot be changed directly. "
                            "Use the appropriate inventory operation."
                        )
                    }
                )

        serializer.save()

    def perform_destroy(self, instance):

        self.check_write_access()

        raise ValidationError(
            "Stock batches cannot be deleted directly. "
            "Use the appropriate stock adjustment or inventory reversal process."
        )
