from inventory.fsm import TRANSFER, next_state
from decimal import Decimal, InvalidOperation

from django.db import transaction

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
                "retailer",
                "product",
                "batch",
                "from_branch",
                "to_branch",
                "created_by",
            )
            .get(pk=stock_transfer_id)
        )

    except StockTransfer.DoesNotExist:
        raise ValueError("Stock transfer not found.")

    # =====================================================
    # PREVENT DUPLICATE PROCESSING
    # =====================================================

    received = next_state(TRANSFER, stock_transfer.status, "receive")

    # =====================================================
    # VALIDATE RETAILER
    # =====================================================

    retailer = stock_transfer.retailer

    if not retailer:
        raise ValueError("Stock transfer must be associated with a retailer.")

    # =====================================================
    # VALIDATE CREATED BY USER
    # =====================================================

    user = stock_transfer.created_by

    if user is None and request is not None:
        user = request.user

    if not is_platform_owner(user):
        check_subscription_write_access(retailer)

    # =====================================================
    # VALIDATE BRANCHES
    # =====================================================

    source_branch = stock_transfer.from_branch
    destination_branch = stock_transfer.to_branch

    if not source_branch or not destination_branch:
        raise ValueError("Source and destination branches are required.")

    if source_branch.id == destination_branch.id:
        raise ValueError("Source and destination branches cannot be the same.")

    if source_branch.retailer_id != retailer.id:
        raise ValueError("Source branch does not belong to this retailer.")

    if destination_branch.retailer_id != retailer.id:
        raise ValueError("Destination branch does not belong to this retailer.")

    if (
        not source_branch.is_active
        or not destination_branch.is_active
        or source_branch.deleted_at is not None
        or destination_branch.deleted_at is not None
    ):
        raise ValueError("Stock transfer cannot use inactive or deleted branches.")

    # =====================================================
    # VALIDATE TRANSFER QUANTITY
    # =====================================================

    try:
        transfer_qty_decimal = Decimal(str(stock_transfer.quantity))

    except (InvalidOperation, TypeError, ValueError):
        raise ValueError("Transfer quantity must be a valid integer.")

    if (
        not transfer_qty_decimal.is_finite()
        or transfer_qty_decimal <= 0
        or transfer_qty_decimal != transfer_qty_decimal.to_integral_value()
    ):
        raise ValueError("Transfer quantity must be a positive whole number.")

    transfer_qty = int(transfer_qty_decimal)

    # =====================================================
    # VALIDATE UNIT COST
    # =====================================================

    try:
        unit_cost = Decimal(str(stock_transfer.unit_cost))

    except (InvalidOperation, TypeError, ValueError):
        raise ValueError("Invalid transfer unit cost.")

    if not unit_cost.is_finite() or unit_cost < 0:
        raise ValueError("Transfer unit cost cannot be negative or invalid.")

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
        raise ValueError("Source stock batch not found.")

    # =====================================================
    # VALIDATE SOURCE BATCH
    # =====================================================

    if source_batch.branch_id != source_branch.id:
        raise ValueError("Stock batch does not belong to the source branch.")

    if source_batch.product_id != stock_transfer.product_id:
        raise ValueError("Stock batch does not belong to the selected product.")

    if source_batch.retailer_id != retailer.id:
        raise ValueError("Source stock batch does not belong to this retailer.")

    if source_batch.quantity < transfer_qty:
        raise ValueError("Insufficient total stock for transfer.")

    if source_batch.available_qty < transfer_qty:
        raise ValueError(
            f"Insufficient available stock for " f"{source_batch.product.name}."
        )

    # =====================================================
    # STORE OLD SOURCE STOCK
    # =====================================================

    old_source_available = source_batch.available_qty
    old_source_quantity = source_batch.quantity

    # =====================================================
    # GET OR CREATE DESTINATION BATCH
    # =====================================================

    destination_lookup = {
        "retailer": retailer,
        "branch": destination_branch,
        "product": source_batch.product,
        "batch_no": source_batch.batch_no,
    }

    destination_defaults = {
        "supplier": source_batch.supplier,
        "units_per_pack": source_batch.units_per_pack,
        "loose_sale_allowed": source_batch.loose_sale_allowed,
        "quantity": 0,
        "available_qty": 0,
        "reserved_qty": 0,
        "purchase_price": source_batch.purchase_price,
        "sale_price": source_batch.sale_price,
        "mrp": source_batch.mrp,
        "expiry_date": source_batch.expiry_date,
        "manufacture_date": source_batch.manufacture_date,
        "is_expired": source_batch.is_expired,
        "created_by": user,
    }

    destination_batch, created = StockBatch.objects.get_or_create(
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
        raise ValueError("Destination batch does not belong to this retailer.")

    if destination_batch.branch_id != destination_branch.id:
        raise ValueError("Destination batch does not belong to the destination branch.")

    if destination_batch.product_id != source_batch.product_id:
        raise ValueError("Destination batch product does not match source batch.")

    if destination_batch.batch_no != source_batch.batch_no:
        raise ValueError("Destination batch number does not match source batch.")

    if (destination_batch.units_per_pack != source_batch.units_per_pack
            or destination_batch.loose_sale_allowed != source_batch.loose_sale_allowed):
        raise ValueError("Source and destination batches use different pack settings.")

    if destination_batch.supplier_id != source_batch.supplier_id:
        raise ValueError("Destination batch supplier does not match source batch.")

    if destination_batch.expiry_date != source_batch.expiry_date:
        raise ValueError("Destination batch expiry date does not match source batch.")

    if destination_batch.manufacture_date != source_batch.manufacture_date:
        raise ValueError(
            "Destination batch manufacture date does not match source batch."
        )

    if destination_batch.purchase_price != source_batch.purchase_price:
        raise ValueError(
            "Destination batch purchase price does not match source batch."
        )

    if destination_batch.sale_price != source_batch.sale_price:
        raise ValueError("Destination batch sale price does not match source batch.")

    if destination_batch.mrp != source_batch.mrp:
        raise ValueError("Destination batch MRP does not match source batch.")

    if destination_batch.is_expired != source_batch.is_expired:
        raise ValueError("Destination batch expiry status does not match source batch.")

    # =====================================================
    # STORE OLD DESTINATION STOCK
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
    # UPDATE TRANSFER COST
    # =====================================================

    stock_transfer.total_cost = Decimal(transfer_qty) * unit_cost

    # =====================================================
    # MARK TRANSFER AS PROCESSED
    # =====================================================

    stock_transfer.status = received

    stock_transfer.save(
        update_fields=[
            "status",
            "total_cost",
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
