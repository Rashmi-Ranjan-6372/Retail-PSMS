from django.db import transaction
from inventory.fsm import RETURN, next_state

from rest_framework.generics import (
    ListCreateAPIView,
    RetrieveUpdateDestroyAPIView,
)
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied, ValidationError

from inventory.models.purchase_return_models import PurchaseReturn
from inventory.serializers.purchase_return_serializers import (
    PurchaseReturnSerializer,
)

from accounts.permissions import IsAdminOrStaff
from subscriptions.utils import check_subscription_write_access

# =====================================================
# PURCHASE RETURN BASE VIEW
# =====================================================


class PurchaseReturnBaseView:

    def is_platform_admin(self):

        user = self.request.user

        return user.is_superuser

    def check_write_access(self):

        if self.is_platform_admin():
            return

        retailer = getattr(self.request.user, "retailer", None)

        if not retailer:
            raise PermissionDenied("Retailer account is not associated with this user.")

        check_subscription_write_access(retailer)

    def get_queryset(self):

        user = self.request.user

        queryset = PurchaseReturn.objects.select_related(
            "retailer",
            "branch",
            "supplier",
            "created_by",
        ).filter(is_deleted=False).prefetch_related("items__product", "items__batch")

        if self.is_platform_admin():
            return queryset

        retailer = getattr(user, "retailer", None)

        if not retailer:
            return queryset.none()

        queryset = queryset.filter(retailer=retailer)

        if user.role == "superadmin":
            return queryset
        return queryset.filter(branch_id=user.branch_id) if user.branch_id else queryset.none()


# =====================================================
# PURCHASE RETURN LIST + CREATE
# =====================================================


class PurchaseReturnListCreateView(
    PurchaseReturnBaseView,
    ListCreateAPIView,
):

    serializer_class = PurchaseReturnSerializer

    permission_classes = [
        IsAuthenticated,
        IsAdminOrStaff,
    ]

    @transaction.atomic
    def perform_create(self, serializer):

        self.check_write_access()

        user = self.request.user

        if self.is_platform_admin():
            serializer.save(created_by=user)
            return

        retailer = getattr(user, "retailer", None)

        if not retailer:
            raise PermissionDenied("Retailer account is not associated with this user.")

        serializer.save(
            retailer=retailer,
            branch=getattr(user, "branch", None),
            created_by=user,
        )


# =====================================================
# PURCHASE RETURN DETAIL
# =====================================================


class PurchaseReturnDetailView(
    PurchaseReturnBaseView,
    RetrieveUpdateDestroyAPIView,
):

    serializer_class = PurchaseReturnSerializer

    permission_classes = [
        IsAuthenticated,
        IsAdminOrStaff,
    ]

    lookup_field = "pk"

    @transaction.atomic
    def perform_update(self, serializer):

        self.check_write_access()

        instance = self.get_queryset().select_for_update().get(pk=serializer.instance.pk)
        if instance.status != "DRAFT":
            raise ValidationError("Only draft purchase returns can be edited.")

        requested = self.request.data.get("status", instance.status)
        if requested == "COMPLETED" and instance.items.exists():
            instance.status = next_state(RETURN, instance.status, "complete")
        elif requested != instance.status:
            raise ValidationError("Add items before completing a draft purchase return.")

        serializer.instance = instance
        serializer.save(
            retailer=instance.retailer,
            branch=instance.branch,
            created_by=instance.created_by,
        )

    def perform_destroy(self, instance):

        self.check_write_access()

        raise ValidationError(
            "Purchase returns cannot be deleted directly. "
            "Cancel the purchase return using a stock-reversal "
            "workflow to maintain inventory and financial records."
        )
