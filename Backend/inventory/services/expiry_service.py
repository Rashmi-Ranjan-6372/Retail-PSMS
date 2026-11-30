from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.utils import timezone

from inventory.models.expiry_damage_models import ExpiryDamage
from inventory.models.stock_batch_models import StockBatch

from subscriptions.utils import check_subscription_write_access
from accounts.permissions import is_platform_owner

# =====================================================
# CONSTANTS
# =====================================================

MAX_STOCK_QUANTITY = 2147483647


# =====================================================
# VALIDATE QUANTITY
# =====================================================


def validate_quantity(quantity):

    try:
        value = Decimal(str(quantity))
    except (InvalidOperation, TypeError, ValueError):
        raise ValueError("Quantity must be a valid integer.")

    if not value.is_finite() or value != value.to_integral_value():
        raise ValueError("Quantity must be a whole number.")

    quantity = int(value)

    if quantity <= 0:
        raise ValueError("Quantity must be greater than zero.")

    if quantity > MAX_STOCK_QUANTITY:
        raise ValueError("Quantity exceeds the maximum allowed value.")

    return quantity


# =====================================================
# GET PLATFORM OWNER STATUS
# =====================================================


def is_platform_owner_user(user):

    return bool(user and is_platform_owner(user))


# =====================================================
# CHECK STOCK SUBSCRIPTION
# =====================================================


def check_stock_subscription(retailer, user):

    if not retailer:
        raise ValueError("Retailer account is required.")

    if is_platform_owner_user(user):
        return

    check_subscription_write_access(retailer)


# =====================================================
# VALIDATE USER ACCESS
# =====================================================


def validate_user_access(user, retailer, branch):

    if not user:
        raise ValueError("Authenticated user is required.")

    if not user.is_active:
        raise ValueError("User account is inactive.")

    if is_platform_owner_user(user):
        return

    if not retailer or user.retailer_id != retailer.id:
        raise ValueError("You do not have permission to access this retailer.")

    user_branch = getattr(user, "branch", None)

    if user_branch and user_branch.id != branch.id:
        raise ValueError("You do not have permission to access this branch.")


# =====================================================
# VALIDATE BRANCH
# =====================================================


def validate_branch(branch, retailer):

    if not branch:
        raise ValueError("Branch is required.")

    if branch.retailer_id != retailer.id:
        raise ValueError("Branch does not belong to this retailer.")

    if (
        not getattr(branch, "is_active", True)
        or getattr(branch, "deleted_at", None) is not None
    ):
        raise ValueError(
            "Cannot process expiry or damage for an inactive or deleted branch."
        )


# =====================================================
# LOCK STOCK BATCHES
# =====================================================


def lock_batches(batch_ids):

    batch_ids = list(set(batch_ids))

    if not batch_ids:
        raise ValueError("At least one stock batch is required.")

    batches = (
        StockBatch.objects.select_for_update().filter(id__in=batch_ids).order_by("id")
    )

    batch_map = {batch.id: batch for batch in batches}

    if len(batch_map) != len(batch_ids):
        raise ValueError("One or more stock batches were not found.")

    return batch_map


# =====================================================
# VALIDATE BATCH OWNERSHIP
# =====================================================


def validate_batch_ownership(batch, retailer, branch):

    if batch.retailer_id != retailer.id:
        raise ValueError("Stock batch does not belong to this retailer.")

    if not branch or batch.branch_id != branch.id:
        raise ValueError("Stock batch does not belong to this branch.")

    if batch.quantity < 0:
        raise ValueError("Stock batch quantity is invalid.")

    if batch.available_qty < 0 or batch.reserved_qty < 0:
        raise ValueError("Stock batch availability is invalid.")

    if batch.available_qty + batch.reserved_qty > batch.quantity:
        raise ValueError(
            f"Stock quantity invariant is violated for batch {batch.batch_no}."
        )


# =====================================================
# VALIDATE STOCK RESTORATION
# =====================================================


def validate_stock_restoration(batch, quantity):

    restored_available = batch.available_qty + quantity

    if restored_available + batch.reserved_qty > batch.quantity:
        raise ValueError(
            f"Cannot restore stock in batch {batch.batch_no}. "
            "Available and reserved quantities would exceed total stock."
        )


# =====================================================
# VALIDATE EXPIRY / DAMAGE BATCH
# =====================================================


def get_validated_batch(batch, user):

    if not batch:
        raise ValueError("Stock batch is required.")

    batch_map = lock_batches([batch.id])
    locked_batch = batch_map[batch.id]

    # Platform Owner derives retailer and branch from the actual batch.
    if is_platform_owner_user(user):
        retailer = locked_batch.retailer
        branch = locked_batch.branch

    else:
        retailer = getattr(user, "retailer", None)
        branch = getattr(user, "branch", None)

        if not retailer:
            raise ValueError("Retailer account is required.")

        if not branch:
            raise ValueError("Branch is required.")

    validate_branch(branch, retailer)

    validate_batch_ownership(
        locked_batch,
        retailer,
        branch,
    )

    validate_user_access(
        user,
        retailer,
        branch,
    )

    return locked_batch, retailer, branch


# =====================================================
# CREATE EXPIRY / DAMAGE ENTRY
# =====================================================


@transaction.atomic
def create_expiry_damage(data, user):

    if not data:
        raise ValueError("Expiry/damage details are required.")

    data = data.copy()

    batch = data.pop("batch", None)
    quantity = validate_quantity(data.pop("quantity", None))

    if not batch:
        raise ValueError("Stock batch is required.")

    # Never accept tenant or creator details from client input.
    data.pop("retailer", None)
    data.pop("branch", None)
    data.pop("created_by", None)

    batch, retailer, branch = get_validated_batch(
        batch,
        user,
    )

    check_stock_subscription(
        retailer,
        user,
    )

    if batch.available_qty < quantity:
        raise ValueError(
            f"Insufficient available stock in batch {batch.batch_no}. "
            f"Available quantity: {batch.available_qty}."
        )

    # Create the expiry/damage record.
    expiry_damage = ExpiryDamage.objects.create(
        retailer=retailer,
        branch=branch,
        batch=batch,
        quantity=quantity,
        created_by=user,
        **data,
    )

    # Deduct available stock.
    batch.available_qty -= quantity

    batch.save(
        update_fields=[
            "available_qty",
            "updated_at",
        ]
    )

    return expiry_damage


# =====================================================
# UPDATE EXPIRY / DAMAGE ENTRY
# =====================================================


@transaction.atomic
def update_expiry_damage(instance, validated_data, user=None):

    if not instance:
        raise ValueError("Expiry/damage entry is required.")

    if user is None:
        raise ValueError("Authenticated user is required.")

    # Lock the expiry/damage record.
    try:
        instance = (
            ExpiryDamage.objects.select_for_update()
            .select_related(
                "retailer",
                "branch",
                "batch",
            )
            .get(pk=instance.pk)
        )

    except ExpiryDamage.DoesNotExist:
        raise ValueError("Expiry/damage entry not found.")

    retailer = instance.retailer
    branch = instance.branch

    validate_user_access(
        user,
        retailer,
        branch,
    )

    check_stock_subscription(
        retailer,
        user,
    )

    validated_data = validated_data.copy()

    # The original tenant, branch and creator cannot be changed.
    validated_data.pop("retailer", None)
    validated_data.pop("branch", None)
    validated_data.pop("created_by", None)

    new_batch = validated_data.pop(
        "batch",
        instance.batch,
    )

    new_quantity = validate_quantity(
        validated_data.pop(
            "quantity",
            instance.quantity,
        )
    )

    if not new_batch:
        raise ValueError("Stock batch is required.")

    old_batch_id = instance.batch_id
    new_batch_id = new_batch.id

    # Lock both batches in a consistent order.
    batch_map = lock_batches([old_batch_id, new_batch_id])

    old_batch = batch_map[old_batch_id]
    new_batch = batch_map[new_batch_id]

    validate_batch_ownership(
        old_batch,
        retailer,
        branch,
    )

    validate_batch_ownership(
        new_batch,
        retailer,
        branch,
    )

    # A record cannot be moved to another branch.
    if new_batch.branch_id != instance.branch_id:
        raise ValueError("Expiry/damage entry cannot be moved to another branch.")

    old_quantity = instance.quantity

    # ---------------------------------------------
    # SAME BATCH UPDATE
    # ---------------------------------------------

    if old_batch_id == new_batch_id:

        restored_available = old_batch.available_qty + old_quantity

        if restored_available + old_batch.reserved_qty > old_batch.quantity:
            raise ValueError(
                "Cannot restore the previous quantity. "
                "Stock has changed since this entry was created."
            )

        if restored_available < new_quantity:
            raise ValueError(
                f"Insufficient available stock in batch " f"{new_batch.batch_no}."
            )

        old_batch.available_qty = restored_available - new_quantity

        old_batch.save(
            update_fields=[
                "available_qty",
                "updated_at",
            ]
        )

    # ---------------------------------------------
    # DIFFERENT BATCH UPDATE
    # ---------------------------------------------

    else:

        # Validate restoration of the original batch.
        validate_stock_restoration(
            old_batch,
            old_quantity,
        )

        # Validate stock availability in the new batch.
        if new_batch.available_qty < new_quantity:
            raise ValueError(
                f"Insufficient available stock in batch "
                f"{new_batch.batch_no}. "
                f"Available quantity: {new_batch.available_qty}."
            )

        # Restore the original batch.
        old_batch.available_qty += old_quantity

        old_batch.save(
            update_fields=[
                "available_qty",
                "updated_at",
            ]
        )

        # Deduct from the new batch.
        new_batch.available_qty -= new_quantity

        new_batch.save(
            update_fields=[
                "available_qty",
                "updated_at",
            ]
        )

    # ---------------------------------------------
    # UPDATE EXPIRY / DAMAGE RECORD
    # ---------------------------------------------

    instance.batch = new_batch
    instance.quantity = new_quantity

    for field, value in validated_data.items():
        setattr(instance, field, value)

    instance.save()

    return instance


# =====================================================
# DELETE EXPIRY / DAMAGE ENTRY
# =====================================================


@transaction.atomic
def delete_expiry_damage(instance, user=None):

    if not instance:
        raise ValueError("Expiry/damage entry is required.")

    if user is None:
        raise ValueError("Authenticated user is required.")

    # Lock the expiry/damage record.
    try:
        instance = (
            ExpiryDamage.objects.select_for_update()
            .select_related(
                "retailer",
                "branch",
                "batch",
            )
            .get(pk=instance.pk)
        )

    except ExpiryDamage.DoesNotExist:
        raise ValueError("Expiry/damage entry not found.")

    retailer = instance.retailer
    branch = instance.branch

    validate_user_access(
        user,
        retailer,
        branch,
    )

    check_stock_subscription(
        retailer,
        user,
    )

    # Lock the associated batch.
    batch_map = lock_batches([instance.batch_id])

    batch = batch_map[instance.batch_id]

    validate_batch_ownership(
        batch,
        retailer,
        branch,
    )

    # Ensure stock can safely be restored.
    validate_stock_restoration(
        batch,
        instance.quantity,
    )

    # Restore stock.
    batch.available_qty += instance.quantity

    batch.save(
        update_fields=[
            "available_qty",
            "updated_at",
        ]
    )

    # Delete the record.
    instance.delete()

    return True
