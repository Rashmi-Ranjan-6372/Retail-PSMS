"""Read-only suggestions. Transfers and supplier credits still need manual review."""
from collections import defaultdict
from datetime import timedelta

from django.db.models import F, Q, Sum
from django.utils import timezone

from inventory.access import active_branches
from inventory.models import SalesItem, StockBatch
from inventory.services.operations_service import batches, stock_key, unit
from subscriptions.models import RetailerSubscription


def stock_map(scope, cross_branch=False):
    retailer = scope["retailer"]
    branches = active_branches(retailer)
    if not cross_branch or not RetailerSubscription.objects.filter(
        retailer=retailer, status="active", start_date__lte=timezone.localdate(),
        expiry_date__gte=timezone.localdate(), cancelled_at=None,
    ).exclude(plan__max_branches=1).exists():
        branches = branches.filter(pk=scope["branch"].pk)
    rows = StockBatch.objects.filter(retailer=retailer, branch__in=branches,
                                     product__retailer=retailer, product__is_active=True, product__deleted_at=None)
    stock = defaultdict(dict)
    usable = Q(is_expired=False, expiry_date__gte=timezone.localdate(), available_qty__gt=0)
    totals = rows.values(
        "product_id", "loose_sale_allowed", "branch_id", "branch__name", "product__minimum_stock"
    ).annotate(qty=Sum("available_qty", filter=usable, default=0)).order_by("branch_id")
    for row in totals:
        minimum = row["product__minimum_stock"]
        key = row["product_id"], row["loose_sale_allowed"]
        stock[key][row["branch_id"]] = (row["branch__name"], row["qty"], 10 if minimum is None else minimum)
    return stock


def transfer_options(scope, requests):
    stock = stock_map(scope, True)
    for key, row in requests.items():
        for branch, (name, qty, minimum) in stock[key].items():
            if branch == scope["branch"].pk or qty <= minimum:
                continue
            amount = min(row["quantity"], qty - minimum)
            if amount > row.get("transfer_qty", 0):
                row.update(transfer_qty=amount, transfer_from=name)


def stock_review(scope, section, owner):
    today = timezone.localdate()
    sold = defaultdict(int)
    if section in ("runway", "dead"):
        window = 30 if section == "runway" else 90
        sales = SalesItem.objects.filter(
            **scope, sales__status="COMPLETED", sales__is_deleted=False,
            sales__created_at__date__range=(today - timedelta(days=window - 1), today),
        )
        totals = sales.values("product_id", "batch__loose_sale_allowed").annotate(
            units=Sum(F("qty") + F("free_qty"))
        ).order_by()
        for line in totals:
            sold[line["product_id"], line["batch__loose_sale_allowed"]] = line["units"]

    stock = stock_map(scope, owner and section in ("expiry", "dead"))
    rows = []
    seen = set()
    suggested = defaultdict(int)
    for batch in batches(scope).filter(product__is_active=True, product__deleted_at=None):
        key = stock_key(batch)
        local = stock[key].get(batch.branch_id)
        available = local[1] if local else 0
        product = str(batch.product)
        if section == "runway":
            if key not in seen:
                seen.add(key)
                rows.append(dict(product=product, unit=unit(key[1]), available=available,
                                 sold_30_days=sold[key],
                                 days_left=round(available * 30 / sold[key], 1) if sold[key] else None))
            continue
        days = (batch.expiry_date - today).days
        if batch.is_expired or days < 0 or not batch.available_qty:
            continue
        if section == "dead":
            if sold[key] or (today - timezone.localdate(batch.created_at)).days < 90:
                continue
        elif days > 90:
            continue
        action = "Check supplier return terms" if batch.supplier_id else "Review stock and stop reordering"
        if section == "returns":
            if not batch.supplier_id:
                continue
        else:
            for branch, (name, qty, minimum) in stock[key].items():
                if branch != batch.branch_id and qty < minimum and days > 7:
                    shortage = minimum - qty - suggested[key, branch]
                    surplus = available - local[2] - suggested[key, batch.branch_id]
                    amount = min(batch.available_qty, shortage, surplus)
                    if amount > 0:
                        suggested[key, branch] += amount
                        suggested[key, batch.branch_id] += amount
                        action = f"Review transfer of {amount} to {name} before expiry"
                        break
        rows.append(dict(product=product, batch=batch.batch_no, unit=unit(key[1]),
                         available=batch.available_qty, expiry=batch.expiry_date,
                         supplier=batch.supplier.name if batch.supplier_id else "—",
                         cost_at_risk=batch.available_qty * batch.purchase_price, suggestion=action))
    if section == "returns":
        rows.sort(key=lambda row: (row["supplier"], row["expiry"]))
    return rows


def recall(scope, number):
    if not number:
        return []
    rows = []
    for batch in batches(scope).filter(batch_no__iexact=number):
        base = dict(product=str(batch.product), batch=batch.batch_no, expiry=batch.expiry_date,
                    unit=unit(batch.loose_sale_allowed), on_hand=batch.quantity, available=batch.available_qty)
        lines = SalesItem.objects.filter(**scope, batch=batch, sales__status="COMPLETED",
                                         sales__is_deleted=False).select_related("sales", "sales__customer")
        if not lines:
            rows.append(dict(**base, invoice="—", date=None, customer="—", sold=0))
        for line in lines:
            sale = line.sales
            rows.append(dict(**base, invoice=sale.invoice_no, date=timezone.localdate(sale.created_at),
                             customer=sale.customer.name if sale.customer_id else "Walk-in",
                             sold=line.qty + line.free_qty))
    return rows
