from datetime import timedelta
from decimal import Decimal

from django.db.models import F, Q, Sum, Window
from django.db.models.functions import RowNumber
from masters.models.suppliers_models import Supplier
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from expenses.models import ExpensePayment
from inventory.models import (
    CashDay,
    Payment,
    PaymentTransaction,
    PurchaseOrder,
    Receipt,
    Sales,
    SalesItem,
    SalesReturn,
    StockAdjustment,
    StockBatch,
    StockCount,
    StockTransaction,
    StockTransactionItem,
)
from inventory.utils.expiry_checker import sellable_batches


def stock_key(batch):
    return batch.product_id, batch.loose_sale_allowed


def unit(loose):
    return "Piece" if loose else "Pack"


def batches(scope):
    return (
        StockBatch.objects.filter(**scope)
        .select_related("product", "supplier")
        .order_by("expiry_date", "id")
    )


def expiry_alerts(scope, today):
    rows = []
    for batch in sellable_batches(batches(scope)).filter(
        expiry_date__lte=today + timedelta(days=90)
    ):
        days = (batch.expiry_date - today).days
        band = 30 if days <= 30 else 60 if days <= 60 else 90
        rows.append(
            dict(
                id=batch.pk,
                product=str(batch.product),
                batch=batch.batch_no,
                expiry=batch.expiry_date,
                days=days,
                alert=f"{band} days",
                available=batch.available_qty,
            )
        )
    return rows


def stock_totals(scope):
    stocks = {}
    for batch in sellable_batches(batches(scope)):
        key = stock_key(batch)
        if key not in stocks:
            stocks[key] = dict(
                product=str(batch.product),
                unit=unit(key[1]),
                available=0,
                oldest=timezone.localdate(batch.created_at),
            )
        row = stocks[key]
        row["available"] += batch.available_qty
        row["oldest"] = min(row["oldest"], timezone.localdate(batch.created_at))
    return stocks


def slow_stock(scope, today):
    lines = (
        SalesItem.objects.filter(
            **scope,
            sales__status="COMPLETED",
            sales__is_deleted=False,
            sales__created_at__date__range=(today - timedelta(days=89), today),
        )
        .values("product_id", "product__name", "batch__loose_sale_allowed")
        .annotate(total=Sum("qty"))
    )
    sold = {
        (line["product_id"], line["batch__loose_sale_allowed"]): line["total"]
        for line in lines
    }
    rows = []
    stock = stock_totals(scope)
    # Keep fast sellers visible even when the last batch has sold out.
    for line in lines:
        key = line["product_id"], line["batch__loose_sale_allowed"]
        if line["total"] >= 30 and key not in stock:
            rows.append(dict(product=line["product__name"], unit=unit(key[1]), available=0,
                             oldest=None, sold=line["total"], status="Fast moving"))
    for key, row in stock.items():
        quantity = sold.get(key, 0)
        age = (today - row["oldest"]).days
        if quantity >= 30:
            status = "Fast moving"
        elif age >= 90 and not quantity:
            status = "Dead stock"
        elif age >= 30 and quantity <= 5:
            status = "Slow moving"
        else:
            continue
        rows.append(dict(**row, sold=quantity, status=status))
    return rows


def supplier_prices(scope):
    # Retain the latest posted price per supplier, separating loose units from packs.
    purchases = (
        StockTransactionItem.objects.filter(
            **scope,
            transaction__transaction_type="PURCHASE",
            transaction__status="POSTED",
            transaction__supplier__is_active=True,
            transaction__supplier__deleted_at__isnull=True,
            product__is_active=True,
            product__deleted_at__isnull=True,
        )
        .select_related("transaction__supplier", "product", "batch")
        .order_by("-transaction__created_at", "-id")
    )
    latest = {}
    for line in purchases:
        supplier = line.transaction.supplier
        key = (*stock_key(line.batch), supplier.pk)
        if key not in latest:
            latest[key] = dict(
                product=str(line.product),
                product_id=line.product_id,
                supplier=supplier.name,
                supplier_id=supplier.pk,
                unit=unit(key[1]),
                loose=key[1],
                price=line.purchase_price,
                date=timezone.localdate(line.transaction.created_at),
            )
    return sorted(
        latest.values(), key=lambda row: (row["product"], row["unit"], row["price"])
    )


def reorder_options(scope):
    suppliers = dict(
        Supplier.objects.filter(
            retailer=scope["retailer"],
            branches=scope["branch"],
            is_active=True,
            deleted_at__isnull=True,
        )
        .order_by("name")
        .values_list("pk", "name")
    )
    pending = {
        (product, loose): (number or pk, status)
        for product, loose, number, pk, status in PurchaseOrder.objects.filter(
            **scope, status__in=["Draft", "Ordered"]
        ).values_list("product_id", "loose", "order_number", "pk", "status")
    }
    stocks = (
        StockBatch.objects.filter(
            **scope,
            product__retailer=scope["retailer"],
            product__is_active=True,
            product__deleted_at__isnull=True,
        )
        .values(
            "product_id",
            "loose_sale_allowed",
            "product__name",
            "product__strength",
            "product__minimum_stock",
            "product__reorder_quantity",
            "product__preferred_supplier_id",
        )
        .annotate(
            available=Sum(
                "available_qty",
                filter=Q(
                    is_expired=False,
                    expiry_date__gte=timezone.localdate(),
                    available_qty__gt=0,
                ),
                default=0,
            )
        )
        .order_by("available", "product__name", "product_id", "loose_sale_allowed")
    )
    rows = {}
    for stock in stocks:
        available = stock["available"]
        minimum = stock["product__minimum_stock"]
        if available > (10 if minimum is None else minimum):
            continue
        key = stock["product_id"], stock["loose_sale_allowed"]
        preferred = stock["product__preferred_supplier_id"]
        number, status = pending.get(key, (None, None))
        rows[key] = dict(
            product_id=key[0],
            product=" ".join(
                filter(
                    None,
                    [
                        stock["product__name"],
                        stock["product__strength"],
                    ],
                )
            ),
            loose=key[1],
            unit=unit(key[1]),
            available=available,
            quantity=stock["product__reorder_quantity"] or max(1, 30 - available),
            preferred=preferred if preferred in suppliers else None,
            prices={},
            pending=number,
            status=status,
        )
    # Only fetch the latest posted cost per product, stock unit and supplier.
    if rows and suppliers:
        lines = (
            StockTransactionItem.objects.filter(
                **scope,
                transaction__transaction_type="PURCHASE",
                transaction__status="POSTED",
                transaction__supplier_id__in=suppliers.keys(),
                product_id__in={k[0] for k in rows},
                batch__branch=scope["branch"],
                batch__retailer=scope["retailer"],
            )
            .annotate(
                position=Window(
                    expression=RowNumber(),
                    partition_by=[
                        F("product_id"),
                        F("batch__loose_sale_allowed"),
                        F("transaction__supplier_id"),
                    ],
                    order_by=[F("transaction__created_at").desc(), F("id").desc()],
                )
            )
            .filter(position=1)
            .order_by("-transaction__created_at", "-id")
            .values_list(
                "product_id",
                "batch__loose_sale_allowed",
                "transaction__supplier_id",
                "purchase_price",
                "batch__units_per_pack",
            )
        )
        for product, loose, supplier, price, size in lines:
            row = rows.get((product, loose))
            if row and price and price > 0:
                row.setdefault("last_supplier", supplier)
                row["prices"][supplier] = dict(price=price, size=size)
    for row in rows.values():
        prices = row["prices"]
        best = min(prices, key=lambda pk: prices[pk]["price"], default=None)
        row["supplier_id"] = row["preferred"] or best
    return rows, suppliers, len({v[0] for v in pending.values()})


def create_orders(scope, user, items=None, status="Draft"):
    rows, suppliers, _ = reorder_options(scope)
    automatic = items is None
    if automatic:
        items = list(rows.values())
    groups = {}
    seen = set()
    for item in items:
        key = item["product_id"], item["loose"]
        row = rows.get(key)
        supplier = item["supplier_id"]
        if not row or row["pending"] or key in seen:
            if automatic:
                continue
            raise ValidationError(
                "Stock or pending orders changed. Refresh and review your selection."
            )
        seen.add(key)
        quote = row["prices"].get(supplier)
        if automatic and not quote:
            continue
        if supplier not in suppliers:
            raise ValidationError("Choose an active supplier for this branch.")
        price = quote["price"] if quote else item.get("price")
        if not price or (
            not automatic
            and (item["price"] != price or item["available"] != row["available"])
        ):
            raise ValidationError(
                "Price or stock changed. Refresh and review the order."
            )
        groups.setdefault(supplier, []).append(
            PurchaseOrder(
                **scope,
                product_id=key[0],
                loose=key[1],
                supplier_id=supplier,
                quantity=item["quantity"],
                price=price,
                created_by=user,
                status=status,
                ordered_at=timezone.now() if status == "Ordered" else None,
            )
        )
    for lines in groups.values():
        first = lines[0]
        first.save()
        first.order_number = first.pk
        first.save(update_fields=["order_number"])
        for line in lines[1:]:
            line.order_number = first.pk
        PurchaseOrder.objects.bulk_create(lines[1:])
    return f"Created {len(groups)} purchase orders ({status.lower()})."


def generate_orders(scope, user):
    return create_orders(scope, user)


def reminders(scope, today):
    rows = []
    bills = Payment.objects.filter(**scope, due_amount__gt=0).select_related("supplier")
    for bill in bills:
        due = bill.due_date or timezone.localdate(bill.created_at) + timedelta(days=30)
        days = (due - today).days
        status = (
            "Overdue"
            if days < 0
            else "Due today" if days == 0 else "Due soon" if days <= 7 else "Upcoming"
        )
        rows.append(
            dict(
                id=bill.id,
                supplier=bill.supplier.name,
                bill=bill.payment_no,
                due=due,
                amount=bill.due_amount,
                status=status,
            )
        )
    return sorted(rows, key=lambda row: row["due"])


def verify_stock(scope, user, data):
    batch = (
        StockBatch.objects.select_for_update().filter(**scope, pk=data["id"]).first()
    )
    if (
        not batch
        or batch.quantity != data["expected"]
        or batch.available_qty != data["available"]
    ):
        raise ValidationError("Stock changed. Refresh and count again.")
    difference = data["counted"] - batch.quantity
    if batch.available_qty + difference < 0:
        raise ValidationError("Count cannot remove reserved or unavailable stock.")
    adjustment = None
    if difference:
        # The existing stock adjustment signal updates the batch once.
        adjustment = StockAdjustment.objects.create(
            **scope,
            created_by=user,
            product=batch.product,
            batch=batch,
            adjustment_type="IN" if difference > 0 else "OUT",
            adjustment_qty=abs(difference),
            unit_price=batch.purchase_price,
            reason="Physical stock verification",
        )
        batch.refresh_from_db()
        movement = StockTransaction.objects.create(
            **scope,
            created_by=user,
            transaction_type=(
                "ADJUSTMENT_PLUS" if difference > 0 else "ADJUSTMENT_MINUS"
            ),
            reference_no=f"COUNT-{adjustment.pk}",
            total_amount=batch.purchase_price * abs(difference),
        )
        StockTransactionItem.objects.create(
            **scope,
            created_by=user,
            transaction=movement,
            product=batch.product,
            batch=batch,
            movement_type=adjustment.adjustment_type,
            qty=abs(difference),
            purchase_price=batch.purchase_price,
            sale_price=batch.sale_price,
            expiry_date=batch.expiry_date,
            available_after=batch.available_qty,
        )
    StockCount.objects.create(
        **scope,
        created_by=user,
        batch=batch,
        expected=data["expected"],
        counted=data["counted"],
        adjustment=adjustment,
    )
    return "Stock count saved."


def total(rows, field):
    value = rows.aggregate(value=Sum(field))["value"] or Decimal("0")
    return value.quantize(Decimal("0.01"))


def cash_summary(scope, date):
    day = CashDay.objects.filter(**scope, date=date).first()
    if day and day.closed_at and day.closing_summary:
        return dict(
            day.closing_summary,
            closed=True,
            counted=day.counted,
            expected=day.expected,
            refunds=day.refunds,
        )
    previous = (
        CashDay.objects.filter(**scope, date__lt=date, closed_at__isnull=False)
        .order_by("-date")
        .first()
    )
    opening = day.opening if day else previous.counted if previous else Decimal("0")
    sales = Sales.objects.filter(**scope, created_at__date=date, is_deleted=False, status="COMPLETED")
    counters = list(sales.values("counter").annotate(amount=Sum("net_amount")).order_by("counter"))
    receipts = Receipt.objects.filter(**scope, created_at__date=date)
    walk_ins = sales.filter(customer=None)

    def collected(entries, invoices):
        # Exchange credit pays part of the bill without bringing in money.
        return (total(entries, "paid_amount") + total(invoices, "paid_amount")
                - total(invoices, "exchange_return__exchange_credit"))

    income = collected(receipts.filter(payment_method="CASH"),
                       walk_ins.filter(remarks__startswith="Walk-in · CASH"))
    expenses = ExpensePayment.objects.filter(
        expense__branch=scope["branch"],
        expense__retailer=scope["retailer"],
        payment_date=date,
        status="completed",
    )
    payments = PaymentTransaction.objects.filter(
        payment__branch=scope["branch"],
        payment__retailer=scope["retailer"],
        transaction_date__date=date,
        payment_method="CASH",
    )
    paid = total(payments.filter(transaction_type="PAYMENT"), "amount") - total(
        payments.filter(transaction_type="REVERSAL"), "amount"
    )
    refunds = total(
        SalesReturn.objects.filter(**scope, created_at__date=date, status="COMPLETED"),
        "refund_amount",
    )
    costs = total(expenses.filter(payment_method="cash"), "amount")
    return dict(
        date=date,
        opening=opening,
        income=income,
        expenses=costs,
        suppliers=paid,
        refunds=day.refunds if day and day.closed_at else refunds,
        refund_total=refunds,
        counters=counters,
        sales=sum((row["amount"] for row in counters), Decimal("0")),
        purchases=total(StockTransaction.objects.filter(**scope, created_at__date=date,
                        transaction_type="PURCHASE", status="POSTED"), "total_amount"),
        collections=collected(receipts, walk_ins),
        all_expenses=total(expenses, "amount"),
        before_refunds=opening + income - costs - paid,
        opened=bool(day),
        closed=bool(day and day.closed_at),
        expected=day.expected if day else None,
        counted=day.counted if day else None,
    )
