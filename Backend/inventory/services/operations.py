from datetime import timedelta
from decimal import Decimal

from django.db.models import Sum
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from expenses.models import ExpensePayment
from inventory.models import (
    CashDay, Payment, PaymentTransaction, PurchaseOrder, Receipt, Sales, SalesItem, SalesReturn,
    StockAdjustment, StockBatch, StockCount, StockTransaction, StockTransactionItem,
)
from inventory.utils.expiry_checker import sellable_batches


def stock_key(batch):
    return batch.product_id, batch.loose_sale_allowed


def unit(loose):
    return "Piece" if loose else "Pack"


def batches(scope):
    return StockBatch.objects.filter(**scope).select_related("product", "supplier").order_by("expiry_date", "id")


def expiry_alerts(scope, today):
    rows = []
    for batch in sellable_batches(batches(scope)).filter(expiry_date__lte=today + timedelta(days=90)):
        days = (batch.expiry_date - today).days
        band = 30 if days <= 30 else 60 if days <= 60 else 90
        rows.append(dict(id=batch.pk, product=str(batch.product), batch=batch.batch_no,
                         expiry=batch.expiry_date, days=days, alert=f"{band} days", available=batch.available_qty))
    return rows


def stock_totals(scope):
    stocks = {}
    for batch in sellable_batches(batches(scope)):
        key = stock_key(batch)
        if key not in stocks:
            stocks[key] = dict(product=str(batch.product), unit=unit(key[1]), available=0,
                               oldest=timezone.localdate(batch.created_at))
        row = stocks[key]
        row["available"] += batch.available_qty
        row["oldest"] = min(row["oldest"], timezone.localdate(batch.created_at))
    return stocks


def slow_stock(scope, today):
    lines = SalesItem.objects.filter(**scope, sales__status="COMPLETED", sales__is_deleted=False,
        sales__created_at__date__range=(today - timedelta(days=89), today)
    ).values("product_id", "batch__loose_sale_allowed").annotate(total=Sum("qty"))
    sold = {(line["product_id"], line["batch__loose_sale_allowed"]): line["total"] for line in lines}
    rows = []
    for key, row in stock_totals(scope).items():
        quantity = sold.get(key, 0)
        age = (today - row["oldest"]).days
        if age >= 90 and not quantity:
            status = "Dead stock"
        elif age >= 30 and quantity <= 5:
            status = "Slow moving"
        else:
            continue
        rows.append(dict(**row, sold=quantity, status=status))
    return rows


def supplier_prices(scope):
    # Retain the latest posted price per supplier, separating loose units from packs.
    purchases = StockTransactionItem.objects.filter(
        **scope, transaction__transaction_type="PURCHASE", transaction__status="POSTED",
        transaction__supplier__is_active=True, transaction__supplier__deleted_at__isnull=True,
        product__is_active=True, product__deleted_at__isnull=True,
    ).select_related("transaction__supplier", "product", "batch").order_by("-transaction__created_at", "-id")
    latest = {}
    for line in purchases:
        supplier = line.transaction.supplier
        key = (*stock_key(line.batch), supplier.pk)
        if key not in latest:
            latest[key] = dict(product=str(line.product), product_id=line.product_id,
                supplier=supplier.name, supplier_id=supplier.pk, unit=unit(key[1]), loose=key[1],
                price=line.purchase_price, date=timezone.localdate(line.transaction.created_at))
    return sorted(latest.values(), key=lambda row: (row["product"], row["unit"], row["price"]))


def generate_orders(scope, user):
    stocks = stock_totals(scope)
    added = 0
    pending = set(PurchaseOrder.objects.filter(**scope, status__in=["Draft", "Ordered"])
                  .values_list("product_id", "loose"))
    for row in supplier_prices(scope):
        key = row["product_id"], row["loose"]
        available = stocks.get(key, {}).get("available", 0)
        if available > 10 or key in pending:
            continue
        _, created = PurchaseOrder.objects.get_or_create(
            **scope, product_id=key[0], loose=key[1], status="Draft",
            defaults=dict(created_by=user, supplier_id=row["supplier_id"],
                          quantity=30 - available, price=row["price"]))
        pending.add(key)
        added += int(created)
    return f"Created {added} purchase order drafts."


def reminders(scope, today):
    rows = []
    bills = Payment.objects.filter(**scope, due_amount__gt=0).select_related("supplier")
    for bill in bills:
        due = bill.due_date or timezone.localdate(bill.created_at) + timedelta(days=30)
        days = (due - today).days
        status = "Overdue" if days < 0 else "Due today" if days == 0 else "Due soon" if days <= 7 else "Upcoming"
        rows.append(dict(id=bill.id, supplier=bill.supplier.name, bill=bill.payment_no, due=due,
                         amount=bill.due_amount, status=status))
    return sorted(rows, key=lambda row: row["due"])


def verify_stock(scope, user, data):
    batch = StockBatch.objects.select_for_update().filter(**scope, pk=data["id"]).first()
    if not batch or batch.quantity != data["expected"] or batch.available_qty != data["available"]:
        raise ValidationError("Stock changed. Refresh and count again.")
    difference = data["counted"] - batch.quantity
    if batch.available_qty + difference < 0:
        raise ValidationError("Count cannot remove reserved or unavailable stock.")
    adjustment = None
    if difference:
        # The existing stock adjustment signal updates the batch once.
        adjustment = StockAdjustment.objects.create(**scope, created_by=user, product=batch.product,
            batch=batch, adjustment_type="IN" if difference > 0 else "OUT", adjustment_qty=abs(difference),
            unit_price=batch.purchase_price, reason="Physical stock verification")
        batch.refresh_from_db()
        movement = StockTransaction.objects.create(**scope, created_by=user,
            transaction_type="ADJUSTMENT_PLUS" if difference > 0 else "ADJUSTMENT_MINUS",
            reference_no=f"COUNT-{adjustment.pk}", total_amount=batch.purchase_price * abs(difference))
        StockTransactionItem.objects.create(**scope, created_by=user, transaction=movement,
            product=batch.product, batch=batch, movement_type=adjustment.adjustment_type,
            qty=abs(difference), purchase_price=batch.purchase_price, sale_price=batch.sale_price,
            expiry_date=batch.expiry_date, available_after=batch.available_qty)
    StockCount.objects.create(**scope, created_by=user, batch=batch, expected=data["expected"],
                              counted=data["counted"], adjustment=adjustment)
    return "Stock count saved."


def total(rows, field):
    value = rows.aggregate(value=Sum(field))["value"] or Decimal("0")
    return value.quantize(Decimal("0.01"))


def cash_summary(scope, date):
    day = CashDay.objects.filter(**scope, date=date).first()
    if day and day.closed_at and day.closing_summary:
        return dict(day.closing_summary, closed=True, counted=day.counted,
                    expected=day.expected, refunds=day.refunds)
    previous = CashDay.objects.filter(**scope, date__lt=date, closed_at__isnull=False).order_by("-date").first()
    opening = day.opening if day else previous.counted if previous else Decimal("0")
    receipts = Receipt.objects.filter(**scope, created_at__date=date, payment_method="CASH")
    walk_ins = Sales.objects.filter(**scope, created_at__date=date, customer=None, is_deleted=False,
                                    status="COMPLETED", remarks__startswith="Walk-in · CASH")
    income = total(receipts, "paid_amount") + total(walk_ins, "paid_amount")
    expenses = ExpensePayment.objects.filter(expense__branch=scope["branch"], expense__retailer=scope["retailer"],
        payment_date=date, payment_method="cash", status="completed")
    payments = PaymentTransaction.objects.filter(payment__branch=scope["branch"], payment__retailer=scope["retailer"],
        transaction_date__date=date, payment_method="CASH")
    paid = total(payments.filter(transaction_type="PAYMENT"), "amount") - total(
        payments.filter(transaction_type="REVERSAL"), "amount")
    refunds = total(SalesReturn.objects.filter(**scope, created_at__date=date, status="COMPLETED"), "refund_amount")
    costs = total(expenses, "amount")
    return dict(date=date, opening=opening, income=income, expenses=costs, suppliers=paid,
                refunds=day.refunds if day and day.closed_at else refunds, refund_total=refunds,
                before_refunds=opening + income - costs - paid, opened=bool(day),
                closed=bool(day and day.closed_at), expected=day.expected if day else None,
                counted=day.counted if day else None)
