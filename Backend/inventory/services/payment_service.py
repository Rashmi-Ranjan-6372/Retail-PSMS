from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.core.exceptions import ValidationError as DjangoValidationError

from inventory.models.payment_models import Payment

# =====================================================
# VALIDATE PAYMENT AMOUNTS
# =====================================================


def validate_payment_amounts(amount, paid_amount):

    try:
        amount = Decimal(str(amount))
        paid_amount = Decimal(str(paid_amount))

    except (InvalidOperation, TypeError, ValueError):

        raise ValueError("Invalid payment amount.")

    if not amount.is_finite() or not paid_amount.is_finite():

        raise ValueError("Payment amounts must be finite numbers.")

    if amount <= Decimal("0.00"):

        raise ValueError("Payment amount must be greater than zero.")

    if paid_amount < Decimal("0.00"):

        raise ValueError("Paid amount cannot be negative.")

    if paid_amount > amount:

        raise ValueError("Paid amount cannot exceed the total payment amount.")

    return amount, paid_amount


# =====================================================
# UPDATE PAYMENT STATUS
# =====================================================


@transaction.atomic
def update_payment_status(payment):

    payment_id = getattr(payment, "pk", payment)

    if not payment_id:

        raise ValueError("Valid payment record is required.")

    try:

        payment = Payment.objects.select_for_update().get(pk=payment_id)

    except Payment.DoesNotExist:

        raise ValueError("Payment record not found.")

    # -------------------------------------------------
    # VALIDATE AMOUNTS
    # -------------------------------------------------

    amount, paid_amount = validate_payment_amounts(
        payment.amount,
        payment.paid_amount,
    )

    # -------------------------------------------------
    # UPDATE PAYMENT
    # -------------------------------------------------

    payment.amount = amount
    payment.paid_amount = paid_amount

    try:

        payment.save(
            update_fields=[
                "amount",
                "paid_amount",
                "due_amount",
                "status",
                "updated_at",
            ]
        )

    except DjangoValidationError as exc:

        raise ValueError(str(exc))

    return payment
