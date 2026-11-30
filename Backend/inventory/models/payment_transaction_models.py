import uuid

from decimal import Decimal, InvalidOperation

from django.db import models, transaction
from django.db.models import Q, F
from django.conf import settings
from django.core.exceptions import ValidationError
from django.utils import timezone

from inventory.models.constants import (
    PAYMENT_METHOD,
    PAYMENT_TRANSACTION_TYPE,
)

from inventory.models.payment_models import Payment

# =====================================================
# PAYMENT TRANSACTION MODEL
# =====================================================


class PaymentTransaction(models.Model):

    payment = models.ForeignKey(Payment,on_delete=models.PROTECT,related_name="transactions",)
    transaction_no = models.CharField(max_length=50,unique=True,blank=True,)
    transaction_type = models.CharField(max_length=20,choices=PAYMENT_TRANSACTION_TYPE,)
    amount = models.DecimalField(max_digits=12,decimal_places=2,)
    payment_method = models.CharField(max_length=30,choices=PAYMENT_METHOD,)
    reference_no = models.CharField(max_length=100,null=True,blank=True,)
    transaction_date = models.DateTimeField(default=timezone.now,)
    remarks = models.TextField(null=True,blank=True,)
    reversal_of = models.ForeignKey("self",on_delete=models.PROTECT,null=True,blank=True,related_name="reversal",)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.SET_NULL,null=True,blank=True,related_name="created_payment_transactions",)
    created_at = models.DateTimeField(auto_now_add=True,)

    # =================================================
    # META
    # =================================================

    class Meta:

        ordering = ["-transaction_date", "-created_at"]

        indexes = [
            models.Index(fields=["payment"]),
            models.Index(fields=["transaction_type"]),
            models.Index(fields=["transaction_date"]),
            models.Index(fields=["created_by"]),
            models.Index(fields=["payment", "transaction_type"]),
            models.Index(fields=["payment", "transaction_date"]),
        ]

        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=0),
                name="payment_transaction_amount_positive",
            ),
            models.CheckConstraint(
                condition=(
                    Q(
                        transaction_type="PAYMENT",
                        reversal_of__isnull=True,
                    )
                    | Q(
                        transaction_type="REVERSAL",
                        reversal_of__isnull=False,
                    )
                ),
                name="payment_transaction_reversal_consistency",
            ),
            models.CheckConstraint(
                condition=(Q(reversal_of__isnull=True) | ~Q(pk=F("reversal_of"))),
                name="payment_transaction_not_self_reversed",
            ),
            models.UniqueConstraint(
                fields=["reversal_of"],
                condition=Q(reversal_of__isnull=False),
                name="unique_payment_transaction_reversal",
            ),
        ]

    # =================================================
    # MODEL VALIDATION
    # =================================================

    def clean(self):

        super().clean()

        # ---------------------------------------------
        # AMOUNT VALIDATION
        # ---------------------------------------------

        try:

            amount = Decimal(str(self.amount))

        except (InvalidOperation, TypeError, ValueError):

            raise ValidationError({"amount": "Invalid transaction amount."})

        if not amount.is_finite() or amount <= Decimal("0.00"):

            raise ValidationError(
                {"amount": "Transaction amount must be greater than zero."}
            )

        self.amount = amount

        # ---------------------------------------------
        # PAYMENT VALIDATION
        # ---------------------------------------------

        if not self.payment_id:

            raise ValidationError({"payment": "Payment record is required."})

        # ---------------------------------------------
        # TRANSACTION TYPE VALIDATION
        # ---------------------------------------------

        if self.transaction_type not in dict(PAYMENT_TRANSACTION_TYPE):

            raise ValidationError(
                {"transaction_type": "Invalid payment transaction type."}
            )

        # ---------------------------------------------
        # PAYMENT METHOD VALIDATION
        # ---------------------------------------------

        if self.payment_method not in dict(PAYMENT_METHOD):

            raise ValidationError({"payment_method": "Invalid payment method."})

        # ---------------------------------------------
        # REVERSAL VALIDATION
        # ---------------------------------------------

        if self.transaction_type == "PAYMENT":

            if self.reversal_of_id:

                raise ValidationError(
                    {
                        "reversal_of": (
                            "Normal payment transactions cannot reference "
                            "another transaction."
                        )
                    }
                )

        elif self.transaction_type == "REVERSAL":

            if not self.reversal_of_id:

                raise ValidationError(
                    {
                        "reversal_of": (
                            "Original payment transaction is required "
                            "for a reversal."
                        )
                    }
                )

            if self.reversal_of_id == self.pk:

                raise ValidationError(
                    {"reversal_of": "A transaction cannot reverse itself."}
                )

            original = self.reversal_of

            if original.transaction_type != "PAYMENT":

                raise ValidationError(
                    {
                        "reversal_of": (
                            "Only original payment transactions can be reversed."
                        )
                    }
                )

            if original.payment_id != self.payment_id:

                raise ValidationError(
                    {
                        "reversal_of": (
                            "Original transaction belongs to another payment."
                        )
                    }
                )

            if original.amount != self.amount:

                raise ValidationError(
                    {
                        "amount": (
                            "Reversal amount must equal the original "
                            "payment transaction amount."
                        )
                    }
                )

            if original.payment_method != self.payment_method:

                raise ValidationError(
                    {
                        "payment_method": (
                            "Reversal payment method must match "
                            "the original transaction."
                        )
                    }
                )

            if self.pk and original.pk == self.pk:

                raise ValidationError({"reversal_of": "Invalid reversal reference."})

    # =================================================
    # SAVE
    # =================================================

    def save(self, *args, **kwargs):

        # ---------------------------------------------
        # PREVENT TRANSACTION MODIFICATION
        # ---------------------------------------------

        if self.pk and PaymentTransaction.objects.filter(pk=self.pk).exists():

            raise ValidationError(
                "Payment transactions are immutable. "
                "Create a reversal instead of modifying a transaction."
            )

        # ---------------------------------------------
        # GENERATE TEMPORARY TRANSACTION NUMBER
        # ---------------------------------------------

        if not self.transaction_no:

            self.transaction_no = f"TEMP-{uuid.uuid4().hex}"

        # ---------------------------------------------
        # VALIDATE
        # ---------------------------------------------

        self.full_clean()

        # ---------------------------------------------
        # GENERATE FINAL TRANSACTION NUMBER
        # ---------------------------------------------

        if self.transaction_no.startswith("TEMP-"):

            with transaction.atomic():

                super().save(*args, **kwargs)

                self.transaction_no = f"PT-{timezone.localdate().year}-{self.pk:06d}"

                super().save(
                    update_fields=[
                        "transaction_no",
                    ]
                )

            return

        super().save(*args, **kwargs)

    # =================================================
    # STRING REPRESENTATION
    # =================================================

    def __str__(self):

        return self.transaction_no
