from django.utils import timezone
from rest_framework.generics import (
    ListCreateAPIView,
    RetrieveUpdateDestroyAPIView,
)
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied, ValidationError

from inventory.models.expiry_damage_models import ExpiryDamage
from inventory.serializers.expiry_damage_serializers import ExpiryDamageSerializer

from inventory.services.expiry_service import (
    create_expiry_damage,
    update_expiry_damage,
    delete_expiry_damage,
)

from accounts.permissions import (
    IsAdminOrStaff,
    is_platform_owner,
)

from inventory.access import check_inventory_write

# =====================================================
# EXPIRY DAMAGE BASE VIEW
# =====================================================


class ExpiryDamageBaseView:

    # -------------------------------------------------
    # PLATFORM OWNER CHECK
    # -------------------------------------------------

    def is_platform_owner_user(self):

        return is_platform_owner(self.request.user)

    # -------------------------------------------------
    # CHECK WRITE ACCESS
    # -------------------------------------------------

    def check_write_access(self):
        if not self.is_platform_owner_user():
            check_inventory_write(self.request.user)

    # -------------------------------------------------
    # GET QUERYSET
    # -------------------------------------------------

    def get_queryset(self):

        user = self.request.user

        queryset = ExpiryDamage.objects.select_related(
            "retailer",
            "branch",
            "product",
            "batch__supplier",
            "created_by",
        )

        # Platform Owner can access all retailers.
        if self.is_platform_owner_user():
            return queryset

        retailer = getattr(user, "retailer", None)

        # Users without a retailer cannot access records.
        if not retailer:
            return queryset.none()

        # Restrict records to the user's retailer.
        queryset = queryset.filter(
            retailer=retailer,
        )

        # Branch-level users can access only their assigned branch.
        branch = getattr(user, "branch", None)

        if branch:
            queryset = queryset.filter(
                branch=branch,
            )

        # Retailer-level users with no assigned branch
        # can access records across their own retailer.
        return queryset


# =====================================================
# EXPIRY DAMAGE LIST + CREATE
# =====================================================


class ExpiryDamageListCreateView(
    ExpiryDamageBaseView,
    ListCreateAPIView,
):

    serializer_class = ExpiryDamageSerializer

    permission_classes = [
        IsAuthenticated,
        IsAdminOrStaff,
    ]

    # -------------------------------------------------
    # CREATE EXPIRY DAMAGE
    # -------------------------------------------------

    def perform_create(self, serializer):

        self.check_write_access()

        batch = serializer.validated_data["batch"]
        if serializer.validated_data["issue_type"] == "EXPIRY" or batch.expiry_date < timezone.localdate():
            raise ValidationError("Use Expired Stock to record a return or disposal.")

        try:
            serializer.instance = create_expiry_damage(serializer.validated_data, self.request.user)
        except ValueError as exc:
            raise ValidationError(str(exc)) from exc


# =====================================================
# EXPIRY DAMAGE DETAIL
# =====================================================


class ExpiryDamageDetailView(
    ExpiryDamageBaseView,
    RetrieveUpdateDestroyAPIView,
):

    serializer_class = ExpiryDamageSerializer

    permission_classes = [
        IsAuthenticated,
        IsAdminOrStaff,
    ]

    lookup_field = "pk"

    # -------------------------------------------------
    # UPDATE EXPIRY DAMAGE
    # -------------------------------------------------

    def perform_update(self, serializer):

        self.check_write_access()

        if hasattr(serializer.instance, "expiredstockaction"):
            raise ValidationError("Confirmed disposals cannot be edited.")

        instance = update_expiry_damage(
            self.get_object(),
            serializer.validated_data,
            self.request.user,
        )

        serializer.instance = instance

    # -------------------------------------------------
    # DELETE EXPIRY DAMAGE
    # -------------------------------------------------

    def perform_destroy(self, instance):

        self.check_write_access()

        if hasattr(instance, "expiredstockaction"):
            raise ValidationError("Confirmed disposals cannot be deleted.")

        delete_expiry_damage(
            instance,
            self.request.user,
        )