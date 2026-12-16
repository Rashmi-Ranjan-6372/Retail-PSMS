from inventory.fsm import ADJUSTMENT, next_state
from decimal import Decimal, InvalidOperation

from django.db import transaction

from rest_framework.exceptions import ValidationError

from inventory.models.stock_adjustment_models import StockAdjustment
from inventory.models.stock_batch_models import StockBatch

from subscriptions.utils import check_subscription_write_access

from accounts.permissions import is_platform_owner
from accounts.views import create_audit_log

# =====================================================
# PROCESS STOCK ADJUSTMENT
# =====================================================


@transaction.atomic
def process_stock_adjustment(stock_adjustment, request=None):

    # =====================================================
    # LOCK STOCK ADJUSTMENT
    # =====================================================

    adjustment_id = getattr(
        stock_adjustment,
        "pk",
        stock_adjustment,
    )

    try:
        stock_adjustment = (
            StockAdjustment.objects.select_for_update()
            .select_related(
                "retailer",
                "branch",
                "product",
                "batch",
                "created_by",
            )
            .get(pk=adjustment_id)
        )

    except StockAdjustment.DoesNotExist:
        raise ValidationError("Stock adjustment not found.")

    # =====================================================
    # PREVENT DUPLICATE PROCESSING
    # =====================================================

    try:
        processed = next_state(ADJUSTMENT, stock_adjustment.is_processed, "process")
    except ValueError as error:
        raise ValidationError("Stock adjustment has already been processed.") from error

    # =====================================================
    # VALIDATE RETAILER
    # =====================================================

    retailer = stock_adjustment.retailer

    if not retailer:
        raise ValidationError("Stock adjustment must be associated with a retailer.")

    # =====================================================
    # VALIDATE CREATED BY USER
    # =====================================================

    user = stock_adjustment.created_by

    if user is None and request is not None:
        user = request.user

    platform_owner = user is not None and is_platform_owner(user)

    # =====================================================
    # SUBSCRIPTION VALIDATION
    # =====================================================

    if not platform_owner:
        check_subscription_write_access(retailer)

    # =====================================================
    # VALIDATE BRANCH
    # =====================================================

    branch = stock_adjustment.branch

    if not branch:
        raise ValidationError("Stock adjustment must have a branch.")

    if branch.retailer_id != retailer.id:
        raise ValidationError("Branch does not belong to this retailer.")

    if not branch.is_active or branch.deleted_at is not None:
        raise ValidationError(
            "Stock adjustment cannot use an inactive or deleted branch."
        )

    # =====================================================
    # LOCK STOCK BATCH
    # =====================================================

    try:
        batch = (
            StockBatch.objects.select_for_update()
            .select_related(
                "product",
                "branch",
                "retailer",
            )
            .get(
                pk=stock_adjustment.batch_id,
                retailer=retailer,
            )
        )

    except StockBatch.DoesNotExist:
        raise ValidationError("Stock batch not found for this retailer.")

    # =====================================================
    # VALIDATE STOCK BATCH OWNERSHIP
    # =====================================================

    if batch.retailer_id != retailer.id:
        raise ValidationError("Stock batch does not belong to this retailer.")

    if batch.branch_id != branch.id:
        raise ValidationError("Stock batch does not belong to this branch.")

    if batch.product_id != stock_adjustment.product_id:
        raise ValidationError("Stock batch does not belong to the selected product.")

    # =====================================================
    # VALIDATE ADJUSTMENT QUANTITY
    # =====================================================

    try:
        qty_decimal = Decimal(str(stock_adjustment.adjustment_qty))

    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError("Adjustment quantity must be a valid integer.")

    if (
        not qty_decimal.is_finite()
        or qty_decimal <= 0
        or qty_decimal != qty_decimal.to_integral_value()
    ):
        raise ValidationError("Adjustment quantity must be a positive whole number.")

    qty = int(qty_decimal)

    # =====================================================
    # VALIDATE UNIT PRICE
    # =====================================================

    try:
        unit_price = Decimal(str(stock_adjustment.unit_price or 0))

    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError("Invalid adjustment unit price.")

    if not unit_price.is_finite() or unit_price < 0:
        raise ValidationError("Adjustment unit price cannot be negative or invalid.")

    # =====================================================
    # STORE OLD STOCK VALUES
    # =====================================================

    old_available_qty = batch.available_qty
    old_quantity = batch.quantity

    # =====================================================
    # STOCK INCREASE
    # =====================================================

    if stock_adjustment.adjustment_type == "IN":

        batch.quantity += qty
        batch.available_qty += qty

    # =====================================================
    # STOCK DECREASE
    # =====================================================

    elif stock_adjustment.adjustment_type == "OUT":

        if batch.available_qty < qty:
            raise ValidationError(
                f"Insufficient available stock for " f"{batch.product.name}."
            )

        batch.quantity -= qty
        batch.available_qty -= qty

    else:
        raise ValidationError("Invalid stock adjustment type. Use IN or OUT.")

    # =====================================================
    # SAVE STOCK BATCH
    # =====================================================

    batch.save(
        update_fields=[
            "quantity",
            "available_qty",
            "updated_at",
        ]
    )

    # =====================================================
    # UPDATE ADJUSTMENT VALUE
    # =====================================================

    stock_adjustment.total_value = Decimal(qty) * unit_price

    stock_adjustment.is_processed = processed

    stock_adjustment.save(
        update_fields=[
            "total_value",
            "is_processed",
            "updated_at",
        ]
    )

    # =====================================================
    # AUDIT LOG
    # =====================================================

    if request or user:

        create_audit_log(
            user=request.user if request else user,
            action="update",
            model_name="StockAdjustment",
            object_id=stock_adjustment.id,
            description=(
                f"Stock adjustment processed. "
                f"Type: {stock_adjustment.adjustment_type} | "
                f"Product: {batch.product.name} | "
                f"Branch: {branch.name} | "
                f"Quantity: {qty} | "
                f"Unit Price: {unit_price} | "
                f"Total Value: {stock_adjustment.total_value} | "
                f"Available Stock: "
                f"{old_available_qty} -> {batch.available_qty} | "
                f"Total Stock: "
                f"{old_quantity} -> {batch.quantity}"
            ),
            request=request,
        )

    return stock_adjustment
