"""Internal POS pick instructions. The customer bill never uses this data."""
from django.db.models import Prefetch

from .models import BatchAllocation, RackMovement


def with_pick_locations(queryset):
    return queryset.select_related("branch__rack_settings").prefetch_related(Prefetch(
        "allocations", queryset=BatchAllocation.objects.select_related(
            "location__parent__parent"
        ).order_by("pk"), to_attr="pos_allocations",
    ))


def pick_locations(batch, quantity):
    settings = getattr(batch.branch, "rack_settings", None)
    if not settings or not settings.enabled or not settings.show_location_at_pos:
        return None
    rows = getattr(batch, "pos_allocations", None)
    if rows is None:
        rows = batch.allocations.select_related("location__parent__parent").order_by("pk")
    picks = []
    for row in rows:
        if row.location.quarantine:
            continue
        units = min(row.quantity, quantity)
        picks.append({"code": str(row.location), "qty": units})
        quantity -= units
        if not quantity:
            break
    if quantity:
        picks.append({"code": None, "qty": quantity})
    return picks


def add_sale_picks(rows):
    invoices = {row["invoice_no"]: row for row in rows}
    movements = RackMovement.objects.filter(
        sale_invoice__in=invoices, source__isnull=False, destination__isnull=True,
        batch__branch__rack_settings__enabled=True,
        batch__branch__rack_settings__show_location_at_pos=True,
    ).select_related("batch__product", "source__parent__parent").order_by("pk")
    for move in movements:
        invoice = invoices[move.sale_invoice]
        if invoice["branch"] == move.batch.branch_id:
            invoice.setdefault("rack_picks", []).append({
                "product": move.batch.product.name, "batch": move.batch.batch_no,
                "code": str(move.source), "qty": move.quantity,
            })
