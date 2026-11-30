from decimal import Decimal, InvalidOperation

from django.db import transaction

from rest_framework.exceptions import ValidationError

from inventory.models.stock_transfer_models import StockTransfer
from inventory.models.stock_batch_models import StockBatch

from subscriptions.utils import check_subscription_write_access

from accounts.permissions import is_platform_owner
from accounts.views import create_audit_log

# =====================================================
# PROCESS STOCK TRANSFER
# =====================================================


@transaction.atomic
def process_stock_transfer(stock_transfer, request=None):

    # =====================================================
    # LOCK STOCK TRANSFER
    # =====================================================

    stock_transfer_id = getattr(
        stock_transfer,
        "pk",
        stock_transfer,
    )

    try:
        stock_transfer = (
            StockTransfer.objects.select_for_update()
            .select_related(
                "product",
                "batch",
                "from_branch",
                "to_branch",
                "retailer",
                "created_by",
            )
            .get(pk=stock_transfer_id)
        )
    except StockTransfer.DoesNotExist:
        raise ValidationError("Stock transfer not found.")

    # =====================================================
    # PREVENT DOUBLE PROCESSING
    # =====================================================

    if stock_transfer.status == "COMPLETED":
        raise ValidationError("Stock transfer has already been processed.")

    # =====================================================
    # VALIDATE RETAILER AND BRANCHES
    # =====================================================

    retailer = stock_transfer.retailer
    source_branch = stock_transfer.from_branch
    destination_branch = stock_transfer.to_branch

    if not retailer:
        raise ValidationError("Stock transfer must be associated with a retailer.")

    if not source_branch or not destination_branch:
        raise ValidationError("Source and destination branches are required.")

    if source_branch.id == destination_branch.id:
        raise ValidationError("Source and destination branches cannot be the same.")

    if (
        source_branch.retailer_id != retailer.id
        or destination_branch.retailer_id != retailer.id
    ):
        raise ValidationError("Both branches must belong to the same retailer.")

    if (
        not source_branch.is_active
        or not destination_branch.is_active
        or source_branch.deleted_at is not None
        or destination_branch.deleted_at is not None
    ):
        raise ValidationError(
            "Stock transfers cannot use inactive or deleted branches."
        )

    # =====================================================
    # SUBSCRIPTION VALIDATION
    # =====================================================

    actor = stock_transfer.created_by

    if actor is None and request is not None:
        actor = request.user

    platform_owner = actor is not None and is_platform_owner(actor)

    if not platform_owner:
        check_subscription_write_access(retailer)

    # =====================================================
    # VALIDATE TRANSFER QUANTITY
    # =====================================================

    try:
        transfer_qty_decimal = Decimal(str(stock_transfer.quantity))
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError("Transfer quantity must be a valid integer.")

    if (
        not transfer_qty_decimal.is_finite()
        or transfer_qty_decimal <= 0
        or transfer_qty_decimal != transfer_qty_decimal.to_integral_value()
    ):
        raise ValidationError("Transfer quantity must be a positive whole number.")

    transfer_qty = int(transfer_qty_decimal)

    # =====================================================
    # VALIDATE UNIT COST
    # =====================================================

    try:
        unit_cost = Decimal(str(stock_transfer.unit_cost))
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError("Invalid transfer unit cost.")

    if not unit_cost.is_finite() or unit_cost < 0:
        raise ValidationError("Transfer unit cost cannot be negative or invalid.")

    # =====================================================
    # LOCK SOURCE BATCH
    # =====================================================

    try:
        source_batch = (
            StockBatch.objects.select_for_update()
            .select_related(
                "product",
                "supplier",
                "branch",
                "retailer",
            )
            .get(
                pk=stock_transfer.batch_id,
                retailer=retailer,
            )
        )
    except StockBatch.DoesNotExist:
        raise ValidationError("Source stock batch not found.")

    # =====================================================
    # VALIDATE SOURCE BATCH
    # =====================================================

    if source_batch.branch_id != source_branch.id:
        raise ValidationError("Stock batch does not belong to the source branch.")

    if source_batch.product_id != stock_transfer.product_id:
        raise ValidationError("Stock batch does not belong to the selected product.")

    if source_batch.retailer_id != retailer.id:
        raise ValidationError("Source stock batch does not belong to this retailer.")

    if source_batch.available_qty < transfer_qty:
        raise ValidationError(
            f"Insufficient available stock for " f"{source_batch.product.name}."
        )

    if source_batch.quantity < transfer_qty:
        raise ValidationError("Insufficient physical stock in the source batch.")

    # =====================================================
    # STORE OLD SOURCE VALUES
    # =====================================================

    old_source_available = source_batch.available_qty
    old_source_quantity = source_batch.quantity

    # =====================================================
    # FIND OR CREATE DESTINATION BATCH
    # =====================================================

    destination_lookup = {
        "retailer": retailer,
        "branch": destination_branch,
        "product": source_batch.product,
        "batch_no": source_batch.batch_no,
    }

    destination_defaults = {
        "supplier": source_batch.supplier,
        "quantity": 0,
        "available_qty": 0,
        "reserved_qty": 0,
        "purchase_price": source_batch.purchase_price,
        "sale_price": source_batch.sale_price,
        "mrp": source_batch.mrp,
        "expiry_date": source_batch.expiry_date,
        "manufacture_date": source_batch.manufacture_date,
        "is_expired": source_batch.is_expired,
        "created_by": actor,
    }

    destination_batch, _ = StockBatch.objects.get_or_create(
        **destination_lookup,
        defaults=destination_defaults,
    )

    # =====================================================
    # LOCK DESTINATION BATCH
    # =====================================================

    destination_batch = (
        StockBatch.objects.select_for_update()
        .select_related(
            "product",
            "supplier",
            "branch",
            "retailer",
        )
        .get(pk=destination_batch.pk)
    )

    # =====================================================
    # VALIDATE DESTINATION BATCH
    # =====================================================

    if destination_batch.retailer_id != retailer.id:
        raise ValidationError("Destination batch does not belong to this retailer.")

    if destination_batch.branch_id != destination_branch.id:
        raise ValidationError(
            "Destination batch does not belong to the destination branch."
        )

    if destination_batch.product_id != source_batch.product_id:
        raise ValidationError("Destination batch product does not match source batch.")

    if destination_batch.batch_no != source_batch.batch_no:
        raise ValidationError("Destination batch number does not match source batch.")

    if destination_batch.supplier_id != source_batch.supplier_id:
        raise ValidationError("Destination batch supplier does not match source batch.")

    if destination_batch.expiry_date != source_batch.expiry_date:
        raise ValidationError(
            "Destination batch expiry date does not match source batch."
        )

    if destination_batch.manufacture_date != source_batch.manufacture_date:
        raise ValidationError(
            "Destination batch manufacture date does not match source batch."
        )

    if destination_batch.purchase_price != source_batch.purchase_price:
        raise ValidationError(
            "Destination batch purchase price does not match source batch."
        )

    if destination_batch.sale_price != source_batch.sale_price:
        raise ValidationError(
            "Destination batch sale price does not match source batch."
        )

    if destination_batch.mrp != source_batch.mrp:
        raise ValidationError("Destination batch MRP does not match source batch.")

    if destination_batch.is_expired != source_batch.is_expired:
        raise ValidationError(
            "Destination batch expiry status does not match source batch."
        )

    # =====================================================
    # STORE OLD DESTINATION VALUES
    # =====================================================

    old_destination_available = destination_batch.available_qty
    old_destination_quantity = destination_batch.quantity

    # =====================================================
    # DEDUCT STOCK FROM SOURCE
    # =====================================================

    source_batch.quantity -= transfer_qty
    source_batch.available_qty -= transfer_qty

    source_batch.save(
        update_fields=[
            "quantity",
            "available_qty",
            "updated_at",
        ]
    )

    # =====================================================
    # ADD STOCK TO DESTINATION
    # =====================================================

    destination_batch.quantity += transfer_qty
    destination_batch.available_qty += transfer_qty

    destination_batch.save(
        update_fields=[
            "quantity",
            "available_qty",
            "updated_at",
        ]
    )

    # =====================================================
    # UPDATE TRANSFER VALUE
    # =====================================================

    stock_transfer.total_cost = Decimal(transfer_qty) * unit_cost

    # =====================================================
    # UPDATE TRANSFER STATUS
    # =====================================================

    stock_transfer.status = "COMPLETED"

    stock_transfer.save(
        update_fields=[
            "total_cost",
            "status",
            "updated_at",
        ]
    )

    # =====================================================
    # AUDIT LOG
    # =====================================================

    if request:

        create_audit_log(
            user=request.user,
            action="update",
            model_name="StockTransfer",
            object_id=stock_transfer.id,
            description=(
                f"Stock transfer completed. "
                f"Transferred {transfer_qty} units of "
                f"{source_batch.product.name} "
                f"from {source_branch.name} "
                f"to {destination_branch.name}. "
                f"Source Available: "
                f"{old_source_available} -> "
                f"{source_batch.available_qty}, "
                f"Source Total: "
                f"{old_source_quantity} -> "
                f"{source_batch.quantity}, "
                f"Destination Available: "
                f"{old_destination_available} -> "
                f"{destination_batch.available_qty}, "
                f"Destination Total: "
                f"{old_destination_quantity} -> "
                f"{destination_batch.quantity}"
            ),
            request=request,
        )

    return stock_transfer
