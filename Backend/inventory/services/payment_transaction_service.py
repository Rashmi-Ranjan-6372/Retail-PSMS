from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.core.exceptions import ValidationError
from django.utils import timezone

from inventory.models.payment_models import Payment
from inventory.models.payment_transaction_models import PaymentTransaction

# =====================================================
# VALIDATE AMOUNT
# =====================================================


def validate_transaction_amount(value):

    try:

        amount = Decimal(str(value))

    except (InvalidOperation, TypeError, ValueError):

        raise ValidationError("Invalid transaction amount.")

    if not amount.is_finite() or amount <= Decimal("0.00"):

        raise ValidationError("Transaction amount must be greater than zero.")

    if amount.as_tuple().exponent < -2:

        raise ValidationError(
            "Transaction amount cannot have more than two decimal places."
        )

    return amount


# =====================================================
# RECALCULATE PAYMENT BALANCE
# =====================================================


def recalculate_payment_balance(payment):

    transactions = PaymentTransaction.objects.filter(payment=payment)

    total_paid = Decimal("0.00")
    total_reversed = Decimal("0.00")

    for item in transactions:

        if item.transaction_type == "PAYMENT":

            total_paid += item.amount

        elif item.transaction_type == "REVERSAL":

            total_reversed += item.amount

    net_paid = total_paid - total_reversed

    if net_paid < Decimal("0.00"):

        raise ValidationError("Payment balance cannot become negative.")

    if net_paid > payment.amount:

        raise ValidationError("Total paid amount cannot exceed the payable amount.")

    payment.paid_amount = net_paid

    payment.save(
        update_fields=[
            "paid_amount",
            "due_amount",
            "status",
            "updated_at",
        ]
    )

    return payment


# =====================================================
# CREATE PAYMENT TRANSACTION
# =====================================================


@transaction.atomic
def create_payment_transaction(
    payment,
    amount,
    payment_method,
    created_by=None,
    reference_no=None,
    remarks=None,
    transaction_date=None,
):

    # ---------------------------------------------
    # LOCK PAYMENT
    # ---------------------------------------------

    try:

        payment = Payment.objects.select_for_update().get(
            pk=getattr(payment, "pk", payment)
        )

    except Payment.DoesNotExist:

        raise ValidationError("Payment record not found.")

    # ---------------------------------------------
    # VALIDATE AMOUNT
    # ---------------------------------------------

    amount = validate_transaction_amount(amount)

    # ---------------------------------------------
    # CHECK OUTSTANDING BALANCE
    # ---------------------------------------------

    if amount > payment.due_amount:

        raise ValidationError(
            "Transaction amount cannot exceed the outstanding balance."
        )

    # ---------------------------------------------
    # CREATE TRANSACTION
    # ---------------------------------------------

    payment_transaction = PaymentTransaction.objects.create(
        payment=payment,
        transaction_type="PAYMENT",
        amount=amount,
        payment_method=payment_method,
        reference_no=reference_no,
        remarks=remarks,
        transaction_date=transaction_date or timezone.now(),
        created_by=created_by,
    )

    # ---------------------------------------------
    # UPDATE PAYMENT BALANCE
    # ---------------------------------------------

    recalculate_payment_balance(payment)

    return payment_transaction


# =====================================================
# REVERSE PAYMENT TRANSACTION
# =====================================================


@transaction.atomic
def reverse_payment_transaction(
    payment_transaction,
    created_by=None,
    remarks=None,
):

    transaction_id = getattr(
        payment_transaction,
        "pk",
        payment_transaction,
    )

    # ---------------------------------------------
    # LOCK ORIGINAL TRANSACTION
    # ---------------------------------------------

    try:

        original = PaymentTransaction.objects.select_for_update().get(pk=transaction_id)

    except PaymentTransaction.DoesNotExist:

        raise ValidationError("Original payment transaction not found.")

    # ---------------------------------------------
    # VALIDATE ORIGINAL TRANSACTION
    # ---------------------------------------------

    if original.transaction_type != "PAYMENT":

        raise ValidationError("Only original payment transactions can be reversed.")

    # ---------------------------------------------
    # LOCK PAYMENT
    # ---------------------------------------------

    payment = Payment.objects.select_for_update().get(pk=original.payment_id)

    # ---------------------------------------------
    # CHECK EXISTING REVERSAL
    # ---------------------------------------------

    if PaymentTransaction.objects.filter(reversal_of=original).exists():

        raise ValidationError("This payment transaction has already been reversed.")

    # ---------------------------------------------
    # CREATE REVERSAL TRANSACTION
    # ---------------------------------------------

    reversal = PaymentTransaction.objects.create(
        payment=payment,
        transaction_type="REVERSAL",
        amount=original.amount,
        payment_method=original.payment_method,
        reference_no=original.reference_no,
        transaction_date=timezone.now(),
        remarks=remarks or "Payment transaction reversed.",
        reversal_of=original,
        created_by=created_by,
    )

    # ---------------------------------------------
    # RECALCULATE PAYMENT BALANCE
    # ---------------------------------------------

    recalculate_payment_balance(payment)

    return reversal
