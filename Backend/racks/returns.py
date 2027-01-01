"""Placement decisions for a posted return, under the invoice and batch locks."""
from django.db import transaction

from .models import BatchAllocation, RackSettings, ReturnPlacement, StorageLocation
from .services import _record


def original_picks(batch, invoice, offset, quantity):
    # Earlier partial returns consume the oldest picks first, even when written off.
    picks = batch.rack_movements.filter(
        sale_invoice=invoice, source__isnull=False, destination__isnull=True,
    ).select_related("source__parent__parent").order_by("pk")
    for pick in picks:
        if offset >= pick.quantity:
            offset -= pick.quantity
            continue
        units = min(quantity, pick.quantity - offset)
        yield pick.source, units
        quantity -= units
        if not quantity:
            return
        offset = 0
    if quantity:
        yield None, quantity


def empty_locations(branch_id):
    # Lock in stable order, then recheck occupancy after any concurrent placements.
    locations = list(StorageLocation.objects.select_for_update().filter(
        branch_id=branch_id, is_active=True,
    ).order_by("pk"))
    occupied = set(BatchAllocation.objects.filter(
        location__branch_id=branch_id,
    ).values_list("location_id", flat=True))
    parents = {loc.pk: loc.parent_id for loc in locations}
    ancestors = {}
    for loc in locations:
        path = []
        parent = loc.parent_id
        while parent:
            path.append(parent)
            parent = parents[parent]
        ancestors[loc.pk] = path
        if loc.pk in occupied:
            occupied.update(path)
    blocked = {loc.pk for loc in locations if loc.maintenance}
    empty = {loc.pk: loc for loc in locations if loc.pk not in occupied
             and loc.pk not in blocked and blocked.isdisjoint(ancestors[loc.pk])}
    return empty, ancestors, set(parents.values())


def alternative(empty, parents, ancestors, reserved, origin):
    def priority(loc):
        return (
            not origin or loc.parent_id != origin.parent_id,
            not origin or not ancestors[loc.pk] or ancestors[loc.pk][-1] != root,
            not origin or loc.kind != origin.kind,
            {"bin": 0, "shelf": 1, "rack": 2}[loc.kind],
            loc.pk,
        )

    root = origin
    while root and root.parent_id:
        root = root.parent
    root = root.pk if root else None
    candidates = (loc for loc in empty.values() if loc.pk not in reserved and loc.pk not in parents)
    return min(candidates, key=priority, default=None)


@transaction.atomic
def place_return(*, record, batch, quantity, previous, restock):
    settings = RackSettings.objects.filter(branch_id=batch.branch_id, enabled=True).first()
    invoice = record.sales.invoice_no
    parts = list(original_picks(batch, invoice, previous, quantity))
    if not settings and not any(origin for origin, _ in parts):
        return

    empty, ancestors, parents = {}, {}, set()
    if restock and settings and BatchAllocation.unassigned(batch) >= quantity:
        if settings.allow_split_allocations or not batch.allocations.exists():
            empty, ancestors, parents = empty_locations(batch.branch_id)
            empty = {pk: loc for pk, loc in empty.items() if not loc.quarantine and (
                (not loc.capacity and loc.refill_at is None) or
                (loc.capacity_unit == "pieces") == batch.loose_sale_allowed
            )}

    # Give all original locations priority before assigning any alternative.
    reserved = {origin.pk for origin, _ in parts if origin and origin.pk in empty}
    for origin, units in parts:
        original = str(origin) if origin else ""
        suitable = {pk: loc for pk, loc in empty.items()
                    if (not loc.capacity or loc.capacity >= units)
                    and loc.storage == (origin.storage if origin else "room")}
        target = suitable.get(origin.pk) if origin else None
        if not target and empty:
            target = alternative(suitable, parents, ancestors, reserved, origin)

        movement = None
        if target:
            BatchAllocation.objects.create(batch=batch, location=target, quantity=units)
            movement = _record(
                batch, record.created_by, None, target, units,
                f"Return {record.return_no} · {invoice} · Original {original or 'unknown'}",
            )
            # A parent and its children now represent the same occupied space.
            empty = {pk: loc for pk, loc in empty.items()
                     if pk != target.pk and target.pk not in ancestors[pk] and pk not in ancestors[target.pk]}
            if not settings.allow_split_allocations:
                empty.clear()
        ReturnPlacement.objects.create(
            sales_return=record, original_code=original, destination_code=str(target) if target else "",
            quantity=units, restocked=restock, movement=movement,
        )
