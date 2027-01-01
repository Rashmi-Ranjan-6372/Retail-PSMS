"""Audited physical placement of existing stock, in the batch's own units."""

from django.core.exceptions import ValidationError
from django.db import transaction

from inventory.models import StockBatch

from .access import accessible_branches
from .models import BatchAllocation, RackMovement, RackSettings


def check_enabled(branch_id):
    if not RackSettings.objects.filter(branch_id=branch_id, enabled=True).exists():
        raise ValidationError("Enable rack management for this branch first.")


def _lock_batch(batch_id, user):
    branches = accessible_branches(user).filter(is_active=True, deleted_at__isnull=True)
    batch = (
        StockBatch.objects.select_for_update()
        .filter(pk=batch_id, branch__in=branches)
        .first()
    )
    if not batch:
        raise ValidationError("Batch unavailable in your branch.")
    check_enabled(batch.branch_id)
    return batch


def _record(batch, user, source, destination, quantity, remarks, *, sale_invoice=""):
    return RackMovement.objects.create(
        batch=batch,
        created_by=user,
        sale_invoice=sale_invoice,
        source=source,
        destination=destination,
        quantity=quantity,
        remarks=remarks,
    )


@transaction.atomic
def move_stock(*, batch, source, destination, quantity, user, remarks=""):
    if type(quantity) is not int or quantity < 1:
        raise ValidationError({"quantity": "Enter a positive whole number."})
    if source == destination:
        raise ValidationError("Choose different source and destination locations.")
    batch = _lock_batch(batch.pk, user)
    allocations = batch.allocations.select_for_update()
    if source is not None:
        current = allocations.filter(location=source).first()
        if not current or current.quantity < quantity:
            raise ValidationError(
                {"quantity": "Insufficient stock at the source location."}
            )
        if current.quantity == quantity:
            current.delete()
        else:
            current.quantity -= quantity
            current.save()

    if destination is not None:
        target = allocations.filter(location=destination).first()
        if target is None:
            target = BatchAllocation(batch=batch, location=destination, quantity=0)
        target.quantity += quantity
        target.save()

    return _record(batch, user, source, destination, quantity, remarks)


def allocate_stock(*, batch, location, quantity, user, remarks=""):
    return move_stock(
        batch=batch,
        source=None,
        destination=location,
        quantity=quantity,
        user=user,
        remarks=remarks,
    )


def release_stock(*, batch, location, quantity, user, remarks=""):
    return move_stock(
        batch=batch,
        source=location,
        destination=None,
        quantity=quantity,
        user=user,
        remarks=remarks,
    )


def _current_allocation(batch, allocation):
    current = batch.allocations.select_for_update().filter(pk=allocation.pk).first()
    if not current or current.updated_at != allocation.updated_at:
        raise ValidationError("Allocation changed. Refresh and try again.")
    return current


@transaction.atomic
def save_allocation(allocation, *, user, remarks=""):
    batch = _lock_batch(allocation.batch_id, user)
    old = _current_allocation(batch, allocation) if allocation.pk else None
    allocation.save()
    before = old.quantity if old else 0
    after = allocation.quantity
    if old and old.location_id != allocation.location_id:
        _record(
            batch, user, old.location, allocation.location, min(before, after), remarks
        )
    if after > before:
        _record(batch, user, None, allocation.location, after - before, remarks)
    elif before > after:
        _record(batch, user, old.location, None, before - after, remarks)
    return allocation


@transaction.atomic
def delete_allocation(allocation, *, user, remarks=""):
    batch = _lock_batch(allocation.batch_id, user)
    current = _current_allocation(batch, allocation)
    current.delete()
    return _record(batch, user, current.location, None, current.quantity, remarks)


@transaction.atomic
def deduct_sale_allocations(*, batch, quantity, sale, user):
    if (
        quantity <= 0
        or not RackSettings.objects.filter(
            branch_id=batch.branch_id, enabled=True
        ).exists()
    ):
        return
    if sale.branch_id != batch.branch_id or sale.retailer_id != batch.retailer_id:
        raise ValidationError("Sale and stock batch must belong to the same branch.")
    placements = list(batch.allocations.select_for_update().order_by("pk"))
    held = sum(row.quantity for row in placements if row.location.quarantine)
    if quantity > batch.quantity - batch.reserved_qty - held:
        raise ValidationError("This sale would consume quarantined or reserved stock.")
    if sum(row.quantity for row in placements) > batch.quantity:
        raise ValidationError(
            f"Correct excess rack allocations for batch {batch.batch_no} before selling."
        )

    for row in placements:
        source = row.location
        if source.quarantine:
            continue
        picked = min(quantity, row.quantity)
        if picked == row.quantity:
            row.delete()
        else:
            row.quantity -= picked
            row.save(update_fields=["quantity", "updated_at"])
        _record(
            batch,
            user,
            source,
            None,
            picked,
            f"Sale {sale.invoice_no}",
            sale_invoice=sale.invoice_no,
        )
        quantity -= picked
        if not quantity:
            break


def place_receipt(batch, location_id, storage, quantity, user, purchase_id):
    from .models import StorageLocation

    settings = RackSettings.objects.filter(
        branch_id=batch.branch_id, enabled=True
    ).first()
    if not location_id:
        if settings and settings.require_location_on_receipt:
            raise ValidationError("Select a storage location for every purchase item.")
        return
    location = StorageLocation.objects.filter(
        pk=location_id,
        branch_id=batch.branch_id,
        is_active=True,
        quarantine="",
        storage=storage,
    ).first()
    if not settings or not location:
        raise ValidationError(
            "Choose an active, compatible receiving location in this branch."
        )
    allocate_stock(
        batch=batch,
        location=location,
        quantity=quantity,
        user=user,
        remarks=f"Purchase #{purchase_id} · {batch.batch_no}",
    )
