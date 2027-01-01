from inventory.fsm import PURCHASE, next_state
from decimal import ROUND_DOWN, Decimal, InvalidOperation, ROUND_HALF_UP

from django.db import transaction
from django.utils import timezone

from inventory.models.stock_transaction_models import StockTransaction
from inventory.models.stock_transaction_item_models import StockTransactionItem
from inventory.models.stock_batch_models import StockBatch

from subscriptions.utils import check_subscription_write_access
from accounts.permissions import is_platform_owner

# =====================================================
# CONSTANTS
# =====================================================

MONEY_PLACES = Decimal("0.01")
ZERO = Decimal("0.00")


# =====================================================
# VALIDATE DECIMAL
# =====================================================


def validate_decimal(value, field_name):

    try:
        value = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise ValueError(f"{field_name} must be a valid number.")

    if not value.is_finite():
        raise ValueError(f"{field_name} must be a finite number.")

    if value < 0:
        raise ValueError(f"{field_name} cannot be negative.")

    if value.as_tuple().exponent < -2:
        raise ValueError(f"{field_name} cannot have more than 2 decimal places.")

    return value.quantize(MONEY_PLACES)


# =====================================================
# VALIDATE WHOLE NUMBER
# =====================================================


def validate_whole_number(value, field_name, allow_zero=False):

    try:
        value = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise ValueError(f"{field_name} must be a valid integer.")

    if not value.is_finite() or value != value.to_integral_value():
        raise ValueError(f"{field_name} must be a whole number.")

    value = int(value)

    if allow_zero:
        if value < 0:
            raise ValueError(f"{field_name} cannot be negative.")
    elif value <= 0:
        raise ValueError(f"{field_name} must be greater than zero.")

    if value > 2147483647:
        raise ValueError(f"{field_name} exceeds the maximum allowed quantity.")

    return value


# =====================================================
# VALIDATE PURCHASE ITEM
# =====================================================


def validate_purchase_item(item, retailer, branch):

    if not isinstance(item, dict):
        raise ValueError("Each purchase item must be a valid object.")

    product = item.get("product")

    if not product:
        raise ValueError("Product is required.")

    if product.retailer_id != retailer.id:
        raise ValueError(f"Product {product} does not belong to this retailer.")

    if not product.is_active:
        raise ValueError(f"Product {product} is inactive.")

    qty = validate_whole_number(
        item.get("qty"),
        "Purchase quantity",
    )

    free_qty = validate_whole_number(
        item.get("free_qty", 0),
        "Free quantity",
        allow_zero=True,
    )

    total_qty = qty + free_qty

    if total_qty > 2147483647:
        raise ValueError("Total stock quantity exceeds the maximum allowed.")

    batch_no = item.get("batch_no")

    if not batch_no or not str(batch_no).strip():
        raise ValueError("Batch number is required.")

    batch_no = str(batch_no).strip()

    purchase_price = validate_decimal(
        item.get("purchase_price"),
        "Purchase price",
    )

    sale_price = validate_decimal(
        item.get("sale_price"),
        "Sale price",
    )

    mrp = validate_decimal(
        item.get("mrp"),
        "MRP",
    )

    if mrp <= 0:
        raise ValueError("MRP must be greater than zero.")

    if sale_price > mrp:
        raise ValueError("Sale price cannot be greater than MRP.")

    expiry_date = item.get("expiry_date")

    if not expiry_date:
        raise ValueError("Expiry date is required.")

    if expiry_date < timezone.localdate():
        raise ValueError(f"Cannot purchase expired batch {batch_no}.")

    manufacture_date = item.get("manufacture_date")

    if manufacture_date and manufacture_date > expiry_date:
        raise ValueError("Manufacture date cannot be after expiry date.")

    if manufacture_date and manufacture_date > timezone.localdate():
        raise ValueError("Manufacture date cannot be in the future.")

    # Compute the bill in packs first. Splitting a pack must not change the supplier debt.
    discount = Decimal(item.get("discount", 0)) / 100
    gst = Decimal(item.get("gst", 0)) / 100
    net_pack_cost = purchase_price * (1 - discount) * (1 + gst)
    item_total = (qty * net_pack_cost).quantize(MONEY_PLACES, rounding=ROUND_HALF_UP)
    loose_sale = item.get("loose_sale_allowed", False)
    units_per_pack = item.get("units_per_pack", 1)
    if loose_sale and units_per_pack < 2:
        raise ValueError("Enter at least two pieces per pack for loose sales.")

    stock_multiplier = units_per_pack if loose_sale else 1
    qty *= stock_multiplier
    free_qty *= stock_multiplier
    total_qty = qty + free_qty
    if total_qty > 2147483647:
        raise ValueError("Total stock quantity exceeds the maximum allowed.")
    purchase_price = (net_pack_cost / stock_multiplier).quantize(MONEY_PLACES, rounding=ROUND_HALF_UP)
    sale_price = (sale_price / stock_multiplier).quantize(MONEY_PLACES, rounding=ROUND_DOWN)
    mrp = (mrp / stock_multiplier).quantize(MONEY_PLACES, rounding=ROUND_DOWN)
    if mrp <= 0 or purchase_price <= 0:
        raise ValueError("Check the pack size and unit prices.")

    if item_total >= Decimal("10000000000"):
        raise ValueError(
            f"Purchase amount for batch {batch_no} exceeds the allowed limit."
        )

    return {
        "product": product,
        "location": item.get("location"),
        "storage": item.get("storage", "room"),
        "units_per_pack": units_per_pack,
        "loose_sale_allowed": loose_sale,
        "qty": qty,
        "free_qty": free_qty,
        "total_qty": total_qty,
        "batch_no": batch_no,
        "purchase_price": purchase_price,
        "sale_price": sale_price,
        "mrp": mrp,
        "expiry_date": expiry_date,
        "manufacture_date": manufacture_date,
        "item_total": item_total,
    }


# =====================================================
# VALIDATE PURCHASE CREATOR
# =====================================================


def validate_purchase_creator(created_by, retailer, branch, platform_owner):

    if not created_by:
        raise ValueError("Purchase creator is required.")

    if not created_by.is_active:
        raise ValueError("Purchase creator is inactive.")

    if platform_owner:
        return

    if created_by.retailer_id != retailer.id:
        raise ValueError("Purchase creator does not belong to this retailer.")

    # Branch-level users must operate within their assigned branch.
    # Retailer-level users with branch=None can manage retailer branches.
    creator_branch_id = getattr(created_by, "branch_id", None)

    if created_by.role != "superadmin" and creator_branch_id != branch.id:
        raise ValueError(
            "You do not have permission to create purchases for this branch."
        )


# =====================================================
# VALIDATE PURCHASE BRANCH
# =====================================================


def validate_purchase_branch(retailer, branch):

    if not branch:
        raise ValueError("Branch is required.")

    if branch.retailer_id != retailer.id:
        raise ValueError("Branch does not belong to this retailer.")

    if not branch.is_active or branch.deleted_at is not None:
        raise ValueError("Cannot create a purchase for an inactive or deleted branch.")


# =====================================================
# VALIDATE PURCHASE SUPPLIER
# =====================================================


def validate_purchase_supplier(retailer, branch, supplier):

    if not supplier:
        raise ValueError("Supplier is required.")

    if supplier.retailer_id != retailer.id:
        raise ValueError("Supplier does not belong to this retailer.")

    if not supplier.is_active:
        raise ValueError("Supplier is inactive.")

    if supplier.deleted_at is not None:
        raise ValueError("Supplier has been deleted.")

    if not supplier.branches.filter(pk=branch.pk).exists():
        raise ValueError("Supplier is not assigned to this branch.")


# =====================================================
# VALIDATE DUPLICATE BATCH ITEMS
# =====================================================


def validate_duplicate_batch_items(validated_items):

    batch_items = {}

    for item in validated_items:

        key = (
            item["product"].id,
            item["batch_no"],
        )

        if key not in batch_items:
            batch_items[key] = item
            continue

        existing = batch_items[key]

        if (
            existing.get("location") != item.get("location")
            or existing.get("storage") != item.get("storage")
            or existing["units_per_pack"] != item["units_per_pack"]
            or existing["loose_sale_allowed"] != item["loose_sale_allowed"]
            or existing["expiry_date"] != item["expiry_date"]
            or existing["manufacture_date"] != item["manufacture_date"]
            or existing["purchase_price"] != item["purchase_price"]
            or existing["sale_price"] != item["sale_price"]
            or existing["mrp"] != item["mrp"]
        ):
            raise ValueError(
                f"Duplicate batch {item['batch_no']} has inconsistent details. "
                "Combine the quantities into one purchase item."
            )

        existing["qty"] += item["qty"]
        existing["free_qty"] += item["free_qty"]
        existing["total_qty"] += item["total_qty"]
        existing["item_total"] += item["item_total"]

    return list(batch_items.values())


# =====================================================
# UPDATE EXISTING BATCH
# =====================================================


def update_existing_batch(
    *,
    batch,
    supplier,
    total_qty,
    purchase_price,
    sale_price,
    mrp,
    expiry_date,
    manufacture_date,
):

    # Never silently change the supplier associated with an existing batch.
    if batch.supplier_id != supplier.id:
        raise ValueError(
            f"Batch {batch.batch_no} is already associated " "with another supplier."
        )

    if batch.expiry_date != expiry_date:
        raise ValueError(f"Expiry date does not match existing batch {batch.batch_no}.")

    if manufacture_date is not None and batch.manufacture_date != manufacture_date:
        raise ValueError(
            f"Manufacture date does not match existing batch {batch.batch_no}."
        )

    old_quantity = batch.quantity

    if old_quantity < 0:
        raise ValueError("Existing batch quantity is invalid.")

    # Weighted-average purchase price.
    if old_quantity + total_qty > 0:

        total_existing_value = Decimal(old_quantity) * batch.purchase_price

        total_new_value = Decimal(total_qty) * purchase_price

        weighted_average = (
            (total_existing_value + total_new_value) / Decimal(old_quantity + total_qty)
        ).quantize(
            MONEY_PLACES,
            rounding=ROUND_HALF_UP,
        )

    else:
        weighted_average = purchase_price

    batch.quantity += total_qty
    batch.available_qty += total_qty

    batch.purchase_price = weighted_average

    # Latest selling price and MRP are applied to the batch.
    batch.sale_price = sale_price
    batch.mrp = mrp

    batch.save(
        update_fields=[
            "quantity",
            "available_qty",
            "purchase_price",
            "sale_price",
            "mrp",
            "updated_at",
        ]
    )

    return batch


# =====================================================
# CREATE PURCHASE
# =====================================================


@transaction.atomic
def create_purchase(
    *,
    retailer,
    branch,
    supplier,
    items,
    created_by,
    remarks=None,
):

    # =================================================
    # VALIDATE RETAILER
    # =================================================

    if not retailer:
        raise ValueError("Retailer is required.")

    # =================================================
    # VALIDATE CREATOR AND PLATFORM OWNER
    # =================================================

    platform_owner = created_by is not None and is_platform_owner(created_by)

    # =================================================
    # SUBSCRIPTION VALIDATION
    # =================================================

    if not platform_owner:
        check_subscription_write_access(retailer)

    # =================================================
    # VALIDATE BRANCH
    # =================================================

    validate_purchase_branch(
        retailer,
        branch,
    )

    # =================================================
    # VALIDATE SUPPLIER
    # =================================================

    validate_purchase_supplier(
        retailer,
        branch,
        supplier,
    )

    # =================================================
    # VALIDATE CREATOR
    # =================================================

    validate_purchase_creator(
        created_by,
        retailer,
        branch,
        platform_owner,
    )

    # =================================================
    # VALIDATE ITEMS
    # =================================================

    if not items:
        raise ValueError("At least one purchase item is required.")

    validated_items = []

    for item in items:

        validated_items.append(
            validate_purchase_item(
                item,
                retailer,
                branch,
            )
        )

    # Combine repeated product/batch entries safely.
    validated_items = validate_duplicate_batch_items(validated_items)

    # =================================================
    # CREATE PURCHASE TRANSACTION
    # =================================================

    purchase = StockTransaction.objects.create(
        retailer=retailer,
        branch=branch,
        supplier=supplier,
        transaction_type="PURCHASE",
        status=next_state(PURCHASE, "DRAFT", "post"),
        remarks=remarks,
        created_by=created_by,
    )

    total_amount = ZERO

    # =================================================
    # PROCESS PURCHASE ITEMS
    # =================================================

    for item in validated_items:

        product = item["product"]
        qty = item["qty"]
        free_qty = item["free_qty"]
        total_qty = item["total_qty"]

        batch_no = item["batch_no"]

        purchase_price = item["purchase_price"]
        sale_price = item["sale_price"]
        mrp = item["mrp"]

        expiry_date = item["expiry_date"]
        manufacture_date = item["manufacture_date"]

        item_total = item["item_total"]

        # =============================================
        # FIND OR CREATE STOCK BATCH
        # =============================================

        batch, created = StockBatch.objects.select_for_update().get_or_create(
            retailer=retailer,
            branch=branch,
            product=product,
            batch_no=batch_no,
            defaults={
                "supplier": supplier,
                "units_per_pack": item["units_per_pack"],
                "loose_sale_allowed": item["loose_sale_allowed"],
                "quantity": total_qty,
                "available_qty": total_qty,
                "reserved_qty": 0,
                "purchase_price": purchase_price,
                "sale_price": sale_price,
                "mrp": mrp,
                "expiry_date": expiry_date,
                "manufacture_date": manufacture_date,
                "created_by": created_by,
            },
        )

        # =============================================
        # UPDATE EXISTING STOCK BATCH
        # =============================================

        if not created:

            if (batch.units_per_pack != item["units_per_pack"]
                    or batch.loose_sale_allowed != item["loose_sale_allowed"]):
                raise ValueError(f"Pack size or loose sale setting differs from existing batch {batch_no}.")
            batch = update_existing_batch(
                batch=batch,
                supplier=supplier,
                total_qty=total_qty,
                purchase_price=purchase_price,
                sale_price=sale_price,
                mrp=mrp,
                expiry_date=expiry_date,
                manufacture_date=manufacture_date,
            )

        # =============================================
        # CALCULATE PURCHASE TOTAL
        # =============================================

        from racks.services import place_receipt
        place_receipt(batch, item["location"], item["storage"], total_qty, created_by, purchase.pk)
        total_amount += item_total

        if total_amount >= Decimal("10000000000"):
            raise ValueError("Total purchase amount exceeds the allowed limit.")

        # =============================================
        # CREATE PURCHASE TRANSACTION ITEM
        # =============================================

        StockTransactionItem.objects.create(
            retailer=retailer,
            branch=branch,
            transaction=purchase,
            product=product,
            batch=batch,
            movement_type="IN",
            qty=qty,
            free_qty=free_qty,
            purchase_price=purchase_price,
            sale_price=sale_price,
            expiry_date=expiry_date,
            total_amount=item_total,
            available_after=batch.available_qty,
            created_by=created_by,
        )

    # =================================================
    # UPDATE PURCHASE TOTAL
    # =================================================

    purchase.total_amount = total_amount

    purchase.save(
        update_fields=[
            "total_amount",
            "updated_at",
        ]
    )

    return purchase
