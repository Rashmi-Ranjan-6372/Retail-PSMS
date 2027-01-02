from collections import defaultdict
from datetime import timedelta
from statistics import mean
from types import SimpleNamespace

from django.db.models import Sum
from django.utils import timezone

from inventory.models import (
    ExpiryDamage, ExpiredStockAction, MonthlyGoal, PurchaseOrder, PurchaseReturn,
    Payment, Receipt, Sales, SalesItem, SalesReturn, StockBatch, StockTransactionItem,
)
from inventory.utils.expiry_checker import sellable_batches
from reports.services.services import DashboardService


def purchases(scope):
    return StockTransactionItem.objects.filter(
        **scope, transaction__status="POSTED", transaction__transaction_type="PURCHASE",
        transaction__supplier__isnull=False,
    ).select_related("transaction__supplier", "batch", "product").order_by("-created_at", "-pk")


def price_history(scope, product):
    rows = []
    for line in purchases(scope).filter(product_id=product):
        batch = line.batch
        size = batch.units_per_pack if batch.loose_sale_allowed else 1
        rows.append(dict(date=timezone.localdate(line.created_at), supplier=line.transaction.supplier.name,
                         supplier_id=line.transaction.supplier_id, size=size, loose=batch.loose_sale_allowed,
                         pack_cost=line.purchase_price * size, invoice=line.transaction.reference_no))
    return rows


def suppliers(scope):
    # Compare only the latest costs for the same product and stock unit.
    prices = defaultdict(dict)
    names = {}
    for line in purchases(scope):
        supplier = line.transaction.supplier
        names[supplier.pk] = supplier.name
        key = line.product_id, line.batch.loose_sale_allowed, line.batch.units_per_pack
        prices[key].setdefault(supplier.pk, line.purchase_price)
    differences = defaultdict(list)
    for quotes in prices.values():
        lowest = min(quotes.values())
        if len(quotes) > 1 and lowest > 0:
            for supplier, price in quotes.items():
                differences[supplier].append(100 * (price - lowest) / lowest)
    orders = defaultdict(dict)
    for order in PurchaseOrder.objects.filter(**scope, status__in=["Ordered", "Received"]).select_related("supplier"):
        names[order.supplier_id] = order.supplier.name
        orders[order.supplier_id][order.order_number or order.pk] = order
    returns = PurchaseReturn.objects.filter(**scope, status="COMPLETED", is_deleted=False)
    credits = dict(returns.values("supplier_id").annotate(value=Sum("total_amount")).values_list("supplier_id", "value"))
    for supplier_id, name in returns.values_list("supplier_id", "supplier__name"):
        names[supplier_id] = name
    rows = []
    for key, name in names.items():
        placed = list(orders[key].values())
        received = [o for o in placed if o.status == "Received"]
        days = [(o.received_at - o.ordered_at).total_seconds() / 86400 for o in received
                if o.ordered_at and o.received_at]
        rows.append(dict(supplier=name, comparable_products=len(differences[key]),
                         above_lowest_pct=round(mean(differences[key]), 1) if differences[key] else None,
                         delayed=sum(day > 7 for day in days) + sum(
                             1 for o in placed if o.status == "Ordered" and o.ordered_at
                             and (timezone.now() - o.ordered_at).total_seconds() > 7 * 86400),
                         placed=len(placed), received=len(received),
                         received_pct=round(100 * len(received) / len(placed)) if placed else None,
                         average_days=round(mean(days), 1) if days else None, returns=credits.get(key, 0)))
    return rows


def completed(scope):
    return Sales.objects.filter(**scope, status="COMPLETED", is_deleted=False)


def timeline(scope, customer):
    sales = completed(scope).filter(customer_id=customer).prefetch_related("sales_returns", "items__batch", "items__product")
    events = []
    for sale in sales:
        lines = {}
        for item in sale.items.all():
            key = str(item.product_id) + (":piece" if item.batch.loose_sale_allowed else "")
            line = lines.setdefault(key, dict(product=key, name=str(item.product), qty=0))
            line["qty"] += item.qty
        events.append(dict(date=sale.created_at, event="Sale", reference=sale.invoice_no,
                           amount=sale.net_amount, outstanding=sale.outstanding, lines=list(lines.values())))
        for row in sale.sales_returns.all():
            if row.status == "COMPLETED":
                events.append(dict(date=row.created_at, event="Return", reference=row.return_no,
                                   amount=row.total_amount, refund=row.refund_amount))
    for row in Receipt.objects.filter(**scope, customer_id=customer, paid_amount__gt=0):
        events.append(dict(date=row.created_at, event="Payment", reference=row.receipt_no, amount=row.paid_amount))
    return sorted(events, key=lambda event: event["date"], reverse=True)


def total(rows, field):
    return rows.aggregate(value=Sum(field))["value"] or 0


def performance(scope, start, end, owner):
    period = SimpleNamespace(start_date=start, end_date=end)
    invoices = completed(scope)
    sales = invoices.filter(created_at__date__range=(start, end))
    returns = SalesReturn.objects.filter(**scope, status="COMPLETED", sales__in=invoices,
                                         created_at__date__range=(start, end))
    revenue = total(sales, "net_amount") - total(returns, "total_amount")
    due = sum(s.outstanding for s in invoices.filter(due_amount__gt=0).prefetch_related("sales_returns"))
    expenses = DashboardService.operating_expenses(**scope, year=period)
    stock = StockBatch.objects.filter(**scope, product__is_active=True, product__deleted_at=None)
    tracked = stock.values("product_id").distinct().order_by().count()
    available = sellable_batches(stock).values("product_id").distinct().order_by().count()
    # Four equal indicators. Dues and availability are current snapshots.
    score = round(25 * (available / tracked if tracked else 0))
    score += 25 * sum([revenue > 0, revenue > expenses, due <= max(0, revenue) / 4])
    result = dict(branch=scope["branch"].name, sales=revenue, invoices=sales.count(),
                  expenses=expenses, dues=due, stocked=f"{available}/{tracked}", health=score)
    result["supplier_dues"] = total(Payment.objects.filter(**scope), "due_amount")
    if owner:
        gross = DashboardService.gross_profit(invoices, **scope, year=period)
        losses = DashboardService.stock_losses(**scope, year=period)
        result["profit"] = gross - expenses - losses if gross is not None else None
    return result


def leakage(scope, start, end):
    period = dict(created_at__date__range=(start, end))
    sales = completed(scope).filter(**period)
    returns = SalesReturn.objects.filter(**scope, **period, status="COMPLETED", sales__is_deleted=False)
    items = SalesItem.objects.filter(**scope, sales__in=sales)
    rows = [dict(source="Invoice discounts", amount=total(sales, "discount")),
            dict(source="Item discounts", amount=total(items, "discount")),
            dict(source="Sales returns", amount=total(returns, "total_amount"))]
    for loss in ExpiryDamage.objects.filter(**scope, **period).values("issue_type").annotate(value=Sum("total_loss")).order_by():
        rows.append(dict(source=loss["issue_type"], amount=loss["value"]))
    credits = ExpiredStockAction.objects.filter(**scope, **period, supplier_return__isnull=False)
    rows.append(dict(source="Uncredited expired stock", amount=total(credits, "cost") - total(credits, "credit")))
    return rows


def heatmap(scope, end):
    rows = [[0] * 24 for _ in range(7)]
    dates = completed(scope).filter(created_at__date__range=(end - timedelta(days=27), end))
    for stamp in dates.values_list("created_at", flat=True):
        local = timezone.localtime(stamp)
        rows[local.weekday()][local.hour] += 1
    return rows


def goals(scope, today):
    month = today.replace(day=1)
    goal = MonthlyGoal.objects.filter(**scope, month=month).first()
    current = performance(scope, month, today, True)
    rows = []
    for key in ("sales", "profit"):
        target = getattr(goal, key, None)
        actual = current[key]
        progress = round(100 * actual / target, 1) if target and actual is not None else None
        rows.append(dict(metric=key.title(), actual=actual, target=target, achieved_pct=progress))
    return rows
