from django.core.exceptions import ValidationError as ModelError
from django.db.models import Q

from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import (
    PermissionDenied,
    ValidationError,
    NotFound,
)

from accounts.permissions import is_platform_owner

from inventory.access import check_inventory_write

from inventory.models.payment_transaction_models import PaymentTransaction

from inventory.serializers.payment_transaction_serializers import (
    PaymentTransactionSerializer,
    PaymentTransactionReversalSerializer,
)

from inventory.services.payment_transaction_service import (
    create_payment_transaction,
    reverse_payment_transaction,
)

# =====================================================
# BASE PAYMENT TRANSACTION VIEW
# =====================================================


class PaymentTransactionBaseView:

    permission_classes = [IsAuthenticated]

    def is_platform_admin(self):

        return is_platform_owner(self.request.user)

    def get_queryset(self):

        user = self.request.user

        queryset = PaymentTransaction.objects.select_related(
            "payment",
            "payment__retailer",
            "payment__branch",
            "payment__supplier",
            "created_by",
            "reversal_of",
        )

        # ---------------------------------------------
        # PLATFORM OWNER
        # ---------------------------------------------

        if self.is_platform_admin():
            return queryset

        # ---------------------------------------------
        # RETAILER VALIDATION
        # ---------------------------------------------

        if not user.retailer_id:
            return queryset.none()

        queryset = queryset.filter(payment__retailer_id=user.retailer_id)

        # ---------------------------------------------
        # RETAILER ADMIN
        # ---------------------------------------------

        if user.role == "superadmin":
            return queryset

        # ---------------------------------------------
        # BRANCH-LEVEL USERS
        # ---------------------------------------------

        if not user.branch_id:
            return queryset.none()

        return queryset.filter(payment__branch_id=user.branch_id)

    def check_write_access(self, retailer):

        if self.is_platform_admin():
            return

        if not retailer:
            raise PermissionDenied("Retailer information is required.")

        if self.request.user.retailer_id != retailer.id:
            raise PermissionDenied("You cannot access another retailer's payment.")

        check_inventory_write(self.request.user)


# =====================================================
# PAYMENT TRANSACTION LIST + CREATE
# =====================================================


class PaymentTransactionListCreateView(
    PaymentTransactionBaseView, generics.ListCreateAPIView
):

    serializer_class = PaymentTransactionSerializer

    def get_queryset(self):

        return super().get_queryset().order_by("-transaction_date", "-created_at")

    def perform_create(self, serializer):

        payment = serializer.validated_data["payment"]

        # ---------------------------------------------
        # RETAILER OWNERSHIP
        # ---------------------------------------------

        if not self.is_platform_admin():

            if payment.retailer_id != self.request.user.retailer_id:
                raise PermissionDenied(
                    "You cannot create a transaction for another retailer."
                )

            # Branch-level users can only transact
            # against payments belonging to their branch.

            if self.request.user.role != "superadmin":

                if not self.request.user.branch_id:
                    raise PermissionDenied("You are not assigned to a branch.")

                if payment.branch_id != self.request.user.branch_id:
                    raise PermissionDenied(
                        "You cannot create a transaction for another branch."
                    )

        self.check_write_access(payment.retailer)

        try:

            serializer.instance = create_payment_transaction(
                payment=payment,
                amount=serializer.validated_data["amount"],
                payment_method=serializer.validated_data["payment_method"],
                created_by=self.request.user,
                reference_no=serializer.validated_data.get("reference_no"),
                remarks=serializer.validated_data.get("remarks"),
                transaction_date=serializer.validated_data.get("transaction_date"),
            )

        except (ValueError, ValidationError, ModelError) as exc:

            raise ValidationError(str(exc))

        except Exception as exc:

            raise ValidationError("Unable to create payment transaction.")


# =====================================================
# PAYMENT TRANSACTION DETAIL
# =====================================================


class PaymentTransactionDetailView(
    PaymentTransactionBaseView, generics.RetrieveAPIView
):

    serializer_class = PaymentTransactionSerializer
    lookup_field = "pk"


# =====================================================
# PAYMENT TRANSACTION REVERSAL
# =====================================================


class PaymentTransactionReverseView(
    PaymentTransactionBaseView, generics.GenericAPIView
):

    serializer_class = PaymentTransactionReversalSerializer

    def post(self, request, pk):

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:

            original_transaction = self.get_queryset().get(pk=pk)

        except PaymentTransaction.DoesNotExist:

            raise NotFound("Payment transaction not found.")

        if original_transaction.transaction_type != "PAYMENT":

            raise ValidationError(
                {"transaction": "Only original payment transactions can be reversed."}
            )

        payment = original_transaction.payment

        self.check_write_access(payment.retailer)

        try:

            reversal = reverse_payment_transaction(
                original_transaction,
                created_by=request.user,
                remarks=serializer.validated_data.get("remarks", ""),
            )

        except (ValueError, ValidationError, ModelError) as exc:

            raise ValidationError(str(exc))

        except Exception as exc:

            raise ValidationError("Unable to reverse payment transaction.")

        response_serializer = PaymentTransactionSerializer(
            reversal, context={"request": request}
        )

        return Response(
            {
                "success": True,
                "message": "Payment transaction reversed successfully.",
                "data": response_serializer.data,
            },
            status=status.HTTP_201_CREATED,
        )
