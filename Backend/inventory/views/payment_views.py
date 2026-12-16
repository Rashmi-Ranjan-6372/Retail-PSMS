from django.db import transaction
from django.shortcuts import get_object_or_404

from rest_framework.generics import (
    ListCreateAPIView,
    RetrieveUpdateAPIView,
)

from rest_framework.permissions import IsAuthenticated

from rest_framework.exceptions import (
    PermissionDenied,
    ValidationError,
)

from inventory.models.payment_models import Payment
from inventory.serializers.payment_serializers import PaymentSerializer
from inventory.services.payment_service import update_payment_status

from accounts.permissions import IsAdminOrStaff
from subscriptions.utils import check_subscription_write_access
from branches.mixins import BranchFilterMixin
from branches.models import Branch

# =====================================================
# PAYMENT BASE VIEW
# =====================================================


class PaymentBaseView(BranchFilterMixin):

    # -------------------------------------------------
    # BASE QUERYSET
    # -------------------------------------------------

    def get_base_queryset(self):

        return Payment.objects.select_related(
            "retailer",
            "branch",
            "supplier",
            "created_by",
        ).prefetch_related("transactions")

    # -------------------------------------------------
    # QUERYSET FILTERING
    # -------------------------------------------------

    def get_queryset(self):

        queryset = self.get_base_queryset()

        return self.filter_queryset_by_user(queryset)

    # -------------------------------------------------
    # WRITE ACCESS
    # -------------------------------------------------

    def check_write_access(self):

        user = self.request.user

        if self.is_platform_owner():
            return

        retailer = getattr(user, "retailer", None)

        if not retailer:
            raise PermissionDenied("Retailer account is not associated with this user.")

        check_subscription_write_access(retailer)

    # -------------------------------------------------
    # VALIDATE SELECTED BRANCH
    # -------------------------------------------------

    def validate_selected_branch(self, branch, retailer):

        if not branch:
            return None

        if branch.retailer_id != retailer.id:
            raise ValidationError(
                {"branch": "Branch does not belong to this retailer."}
            )

        if not branch.is_active or branch.deleted_at is not None:
            raise ValidationError({"branch": "Selected branch is inactive or deleted."})

        return branch

    # -------------------------------------------------
    # GET CREATE BRANCH
    # -------------------------------------------------

    def get_create_branch(self, request):

        user = request.user

        # Platform Owner can select a branch or create
        # a retailer-wide payment if branch is optional.
        if self.is_platform_owner():

            retailer = request.data.get("retailer")

            if not retailer:
                raise ValidationError({"retailer": "Please select a retailer."})

            branch_id = request.data.get("branch")

            if not branch_id:
                return None

            branch = get_object_or_404(
                Branch,
                pk=branch_id,
                retailer_id=retailer.pk,
                is_active=True,
                deleted_at__isnull=True,
            )

            return branch

        # Retailer superadmin can select a branch.
        if self.is_super_admin():

            branch_id = request.data.get("branch")

            if not branch_id:
                raise ValidationError(
                    {"branch": "Branch is required to create a payment."}
                )

            retailer = getattr(user, "retailer", None)

            if not retailer:
                raise PermissionDenied(
                    "Retailer account is not associated with this user."
                )

            branch = get_object_or_404(
                Branch,
                pk=branch_id,
                retailer_id=retailer.id,
                is_active=True,
                deleted_at__isnull=True,
            )

            return branch

        # Other branch-level users must use their assigned branch.
        branch = getattr(user, "branch", None)

        if not self.is_valid_user_branch(user, branch):
            raise PermissionDenied("You are not assigned to an active branch.")

        return branch


# =====================================================
# PAYMENT LIST + CREATE
# =====================================================


class PaymentListCreateView(
    PaymentBaseView,
    ListCreateAPIView,
):

    serializer_class = PaymentSerializer

    permission_classes = [
        IsAuthenticated,
        IsAdminOrStaff,
    ]

    # -------------------------------------------------
    # CREATE PAYMENT
    # -------------------------------------------------

    @transaction.atomic
    def perform_create(self, serializer):

        self.check_write_access()

        user = self.request.user

        # ---------------------------------------------
        # PLATFORM OWNER
        # ---------------------------------------------

        if self.is_platform_owner():

            retailer = serializer.validated_data.get("retailer")

            if not retailer:
                raise ValidationError({"retailer": "Please select a retailer."})

            branch = serializer.validated_data.get("branch")

            branch = self.validate_selected_branch(
                branch,
                retailer,
            )

        # ---------------------------------------------
        # OTHER USERS
        # ---------------------------------------------

        else:

            retailer = getattr(user, "retailer", None)

            if not retailer:
                raise PermissionDenied(
                    "Retailer account is not associated with this user."
                )

            branch = self.get_create_branch(self.request)

            if not branch:
                raise ValidationError({"branch": "Branch is required."})

            self.validate_selected_branch(
                branch,
                retailer,
            )

        # ---------------------------------------------
        # CREATE PAYMENT
        # ---------------------------------------------

        payment = serializer.save(
            retailer=retailer,
            branch=branch,
            created_by=user,
        )

        # Recalculate payment status after creation.
        update_payment_status(payment)


# =====================================================
# PAYMENT DETAIL
# =====================================================


class PaymentDetailView(
    PaymentBaseView,
    RetrieveUpdateAPIView,
):

    serializer_class = PaymentSerializer

    permission_classes = [
        IsAuthenticated,
        IsAdminOrStaff,
    ]

    lookup_field = "pk"

    # -------------------------------------------------
    # UPDATE PAYMENT
    # -------------------------------------------------

    @transaction.atomic
    def perform_update(self, serializer):

        self.check_write_access()

        instance = serializer.instance

        serializer.save(
            retailer=instance.retailer,
            branch=instance.branch,
            supplier=instance.supplier,
            created_by=instance.created_by,
        )