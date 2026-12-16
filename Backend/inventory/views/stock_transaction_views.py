from django.db import transaction

from rest_framework.generics import (
    ListCreateAPIView,
    RetrieveUpdateDestroyAPIView,
)
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied, ValidationError

from inventory.models.stock_transaction_models import StockTransaction
from inventory.serializers.stock_transaction_serializers import (
    StockTransactionSerializer,
)

from accounts.permissions import IsAdminOrStaff
from branches.mixins import BranchFilterMixin
from inventory.access import check_inventory_write

# =====================================================
# STOCK TRANSACTION BASE VIEW
# =====================================================


class StockTransactionBaseView(BranchFilterMixin):
    queryset = StockTransaction.objects.select_related(
        "retailer", "branch", "supplier", "customer", "created_by",
    ).prefetch_related("items__product", "items__batch")

    def check_write_access(self):
        if not self.is_platform_owner():
            check_inventory_write(self.request.user)

# =====================================================
# STOCK TRANSACTION LIST + CREATE
# =====================================================


class StockTransactionListCreateView(
    StockTransactionBaseView,
    ListCreateAPIView,
):

    serializer_class = StockTransactionSerializer

    permission_classes = [
        IsAuthenticated,
        IsAdminOrStaff,
    ]

    @transaction.atomic
    def perform_create(self, serializer):

        self.check_write_access()

        user = self.request.user

        retailer = getattr(user, "retailer", None)
        branch = getattr(user, "branch", None)

        if not retailer:
            raise PermissionDenied(
                "A retailer must be associated with the user to create a stock transaction."
            )

        if not branch:
            raise PermissionDenied(
                "A branch must be associated with the user to create a stock transaction."
            )

        serializer.save(
            retailer=retailer,
            branch=branch,
            created_by=user,
        )


# =====================================================
# STOCK TRANSACTION DETAIL
# =====================================================


class StockTransactionDetailView(
    StockTransactionBaseView,
    RetrieveUpdateDestroyAPIView,
):

    serializer_class = StockTransactionSerializer

    permission_classes = [
        IsAuthenticated,
        IsAdminOrStaff,
    ]

    lookup_field = "pk"

    @transaction.atomic
    def perform_update(self, serializer):

        self.check_write_access()

        raise ValidationError(
            "Stock transactions cannot be updated directly. "
            "Use a dedicated transaction correction or reversal workflow."
        )

    def perform_destroy(self, instance):

        self.check_write_access()

        raise ValidationError(
            "Stock transactions cannot be deleted directly. "
            "Use a reversal transaction to maintain accurate stock history."
        )
