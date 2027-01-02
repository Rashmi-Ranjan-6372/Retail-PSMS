from inventory.fsm import INVOICE, next_state
from decimal import Decimal, InvalidOperation

from django.db import transaction

from racks.services import deduct_sale_allocations
from racks.picking import pick_locations

from inventory.models.sales_models import Sales
from inventory.models.sales_item_models import SalesItem
from inventory.models.stock_batch_models import StockBatch

from inventory.utils.expiry_checker import is_batch_expired, sellable_batches

from subscriptions.utils import (
    check_subscription_write_access,
)

from accounts.views import create_audit_log

# =====================================================
# DECIMAL VALIDATION
# =====================================================


def previous_dues(queryset, customer_id, branch_id):
    invoices = queryset.filter(
        customer_id=customer_id, branch_id=branch_id, status="COMPLETED",
        is_deleted=False, due_amount__gt=0,
    ).prefetch_related("sales_returns").order_by("created_at", "pk")
    return [
        {"invoice_no": invoice.invoice_no, "created_at": invoice.created_at.isoformat(),
         "outstanding": format(balance, ".2f")}
        for invoice in invoices if (balance := invoice.outstanding) > 0
    ]


def get_decimal(value, field_name):

    try:
        value = Decimal(str(value if value is not None else 0))
    except (InvalidOperation, TypeError, ValueError):
        raise ValueError(f"Invalid {field_name}.")

    if not value.is_finite():
        raise ValueError(f"Invalid {field_name}.")

    return value


# =====================================================
# PAYMENT STATUS
# =====================================================


def calculate_payment_status(net_amount, paid_amount):

    due_amount = max(Decimal("0.00"), net_amount - paid_amount)

    if due_amount == 0:
        payment_status = "PAID"

    elif paid_amount > 0:
        payment_status = "PARTIAL"

    else:
        payment_status = "UNPAID"

    return due_amount, payment_status


# =====================================================
# CREATE SALE
# =====================================================


def allocate_fefo(retailer, branch, items):
    """Lock sellable batches in expiry order, then split each requested product."""
    products = [item["product"] for item in items if "product" in item]
    if not products:
        return items, {}
    # A pack and a piece of the same product must never share a FEFO queue.
    stock_keys = [(item["product"], item.get("loose_sale_allowed", False))
                  for item in items if "product" in item]
    if len(products) != len(items) or len(set(stock_keys)) != len(products):
        raise ValueError("Use one line per product for automatic stock allocation.")

    grouped = {key: [] for key in stock_keys}
    locked = {}
    scoped = StockBatch.objects.select_for_update().select_related("product").filter(
        retailer=retailer, branch=branch, product_id__in=products, product__retailer=retailer,
    )
    batches = sellable_batches(scoped).order_by("product_id", "expiry_date", "created_at", "pk")
    for batch in batches:
        key = (batch.product_id, batch.loose_sale_allowed)
        if key not in grouped:
            continue
        grouped[key].append(batch)
        locked[batch.pk] = batch

    allocations = []
    for item in items:
        remaining = item["qty"]
        parts = []
        for batch in grouped[item["product"], item.get("loose_sale_allowed", False)]:
            qty = min(batch.available_qty, remaining)
            parts.append({"batch": batch.pk, "qty": qty, "sale_price": batch.sale_price})
            remaining -= qty
            if remaining == 0:
                break
        if remaining:
            raise ValueError("Insufficient available stock. Refresh the product list and check quantities.")
        for preview, part in zip(item.get("expected", []), parts):
            if "picks" in preview:
                part["picks"] = pick_locations(locked[part["batch"]], part["qty"])
                if preview["picks"] != part["picks"]:
                    raise ValueError("Rack locations changed. Reopen the sale to review the picking locations.")
        if "expected" in item and item["expected"] != parts:
            raise ValueError("Stock or prices changed. Reopen the sale to review the latest batches.")
        allocations.extend(parts)
    return allocations, locked


@transaction.atomic
def create_sale(
    *,
    retailer,
    branch,
    customer,
    items,
    paid_amount,
    created_by,
    checkout_id=None,
    counter="Main",
    previous_payment=0,
    discount=0,
    remarks=None,
    request=None,
):

    # =====================================================
    # SUBSCRIPTION VALIDATION
    # =====================================================

    if not created_by.is_superuser:

        check_subscription_write_access(retailer)


    # =====================================================
    # VALIDATE RETAILER AND BRANCH
    # =====================================================

    if not branch or branch.retailer_id != retailer.id:
        raise ValueError("Branch does not belong to this retailer.")

    # =====================================================
    # VALIDATE CUSTOMER
    # =====================================================

    if customer and customer.retailer_id != retailer.id:
        raise ValueError("Customer does not belong to this retailer.")

    # =====================================================
    # VALIDATE INPUT
    # =====================================================

    if not items:
        raise ValueError("Sale must contain at least one item.")

    paid_amount = get_decimal(paid_amount, "paid amount")

    discount = get_decimal(discount, "sale discount")

    if paid_amount < 0:
        raise ValueError("Paid amount cannot be negative.")

    if discount < 0:
        raise ValueError("Sale discount cannot be negative.")

    # =====================================================
    # VALIDATE ITEMS AND LOCK BATCHES
    # =====================================================

    items, locked = allocate_fefo(retailer, branch, items)
    seen = set()
    validated_items = []
    total_amount = Decimal("0.00")

    for item in items:

        try:
            batch_id = item["batch"]
        except (KeyError, TypeError):
            raise ValueError("Batch ID is required for every sale item.")

        try:
            batch = locked.get(batch_id) or (
                StockBatch.objects.select_for_update()
                .select_related("product")
                .get(id=batch_id, retailer=retailer)
            )
        except StockBatch.DoesNotExist:
            raise ValueError(f"Stock batch {batch_id} not found.")

        if batch.pk in seen:
            raise ValueError("Combine duplicate batches into one line.")
        seen.add(batch.pk)
        if not batch.product.is_active or batch.product.deleted_at:
            raise ValueError("Select an active product.")
        if batch.branch_id != branch.id:
            raise ValueError(f"{batch.product.name} does not belong to this branch.")

        if batch.is_expired or is_batch_expired(batch):
            raise ValueError(f"{batch.product.name} batch is expired.")

        # =============================================
        # QUANTITY VALIDATION
        # =============================================

        try:
            qty = int(item.get("qty", 0))
            free_qty = int(item.get("free_qty", 0))
        except (TypeError, ValueError):
            raise ValueError("Quantity and free quantity must be valid integers.")

        if qty <= 0:
            raise ValueError(
                f"Sale quantity must be greater than zero for {batch.product.name}."
            )

        if free_qty < 0:
            raise ValueError("Free quantity cannot be negative.")

        total_required_qty = qty + free_qty

        if batch.available_qty < total_required_qty:
            raise ValueError(f"Insufficient stock for {batch.product.name}.")

        # =============================================
        # PRICE AND DISCOUNT VALIDATION
        # =============================================

        unit_price = get_decimal(batch.sale_price, "unit price")

        item_discount = get_decimal(item.get("discount", 0), "item discount")

        tax_percent = get_decimal(item.get("tax_percent", 0), "tax percentage")

        if unit_price < 0:
            raise ValueError("Unit price cannot be negative.")

        if item_discount < 0:
            raise ValueError("Item discount cannot be negative.")

        if tax_percent < 0:
            raise ValueError("Tax percentage cannot be negative.")

        # =============================================
        # CALCULATE ITEM AMOUNT
        # =============================================

        base_amount = Decimal(qty) * unit_price

        if item_discount > base_amount:
            raise ValueError(
                f"Item discount cannot exceed item amount for {batch.product.name}."
            )

        discounted_amount = base_amount - item_discount

        tax_amount = (discounted_amount * tax_percent / Decimal("100")).quantize(Decimal("0.01"))

        final_amount = discounted_amount + tax_amount

        total_amount += final_amount

        validated_items.append(
            {
                "batch": batch,
                "qty": qty,
                "free_qty": free_qty,
                "total_required_qty": total_required_qty,
                "unit_price": unit_price,
                "discount": item_discount,
                "tax_percent": tax_percent,
                "tax_amount": tax_amount,
                "amount": final_amount,
            }
        )

    # =====================================================
    # CALCULATE SALE TOTALS
    # =====================================================

    if discount > total_amount:
        raise ValueError("Sale discount cannot exceed the total amount.")

    net_amount = max(Decimal("0.00"), total_amount - discount)

    if paid_amount > net_amount:
        raise ValueError("Paid amount cannot exceed the net sale amount.")

    due_amount, payment_status = calculate_payment_status(net_amount, paid_amount)

    # =====================================================
    # CREATE SALE
    # =====================================================

    if not customer and due_amount:
        raise ValueError("Select a customer for an unpaid balance.")

    if customer and due_amount:
        from masters.models import Customer
        customer = Customer.objects.select_for_update().get(pk=customer.pk, retailer=retailer)
        if customer.credit_limit is not None:
            invoices = Sales.objects.filter(customer=customer, retailer=retailer, status="COMPLETED",
                is_deleted=False, due_amount__gt=0).prefetch_related("sales_returns")
            unpaid = sum(row.outstanding for row in invoices) - previous_payment
            if unpaid + due_amount > customer.credit_limit:
                available = max(0, customer.credit_limit - unpaid)
                raise ValueError(f"Credit limit exceeded. Remaining credit is ₹{available:.2f}.")

    dues = previous_dues(
        Sales.objects.filter(retailer=retailer), customer.pk, branch.pk
    ) if customer else []
    sale = Sales.objects.create(
        checkout_id=checkout_id,
        counter=counter,
        previous_dues=dues,
        retailer=retailer,
        branch=branch,
        customer=customer,
        total_amount=total_amount,
        discount=discount,
        net_amount=net_amount,
        paid_amount=paid_amount,
        due_amount=due_amount,
        payment_status=payment_status,
        status=next_state(INVOICE, "DRAFT", "complete"),
        remarks=remarks,
        created_by=created_by,
    )

    # =====================================================
    # DEDUCT STOCK AND CREATE SALE ITEMS
    # =====================================================

    from inventory.models import StockTransaction, StockTransactionItem
    movement = StockTransaction.objects.create(
        retailer=retailer, branch=branch, customer=customer, created_by=created_by,
        transaction_type="SALE", reference_no=sale.invoice_no, total_amount=sale.net_amount,
    )
    for data in validated_items:

        batch = data["batch"]

        total_required_qty = data["total_required_qty"]

        deduct_sale_allocations(batch=batch, quantity=total_required_qty, sale=sale, user=created_by or sale.created_by)
        batch.quantity -= total_required_qty
        batch.available_qty -= total_required_qty

        batch.save(update_fields=["quantity", "available_qty", "updated_at"])

        line = SalesItem.objects.create(
            retailer=retailer,
            branch=branch,
            sales=sale,
            product=batch.product,
            batch=batch,
            qty=data["qty"],
            free_qty=data["free_qty"],
            unit_price=data["unit_price"],
            discount=data["discount"],
            tax_percent=data["tax_percent"],
            tax_amount=data["tax_amount"],
            amount=data["amount"],
            created_by=created_by,
        )

    # =====================================================
    # AUDIT LOG
    # =====================================================

        StockTransactionItem.objects.create(
            retailer=retailer, branch=branch, transaction=movement, product=batch.product,
            batch=batch, movement_type="OUT", qty=line.qty, free_qty=line.free_qty,
            purchase_price=batch.purchase_price, sale_price=line.unit_price,
            expiry_date=batch.expiry_date, available_after=batch.available_qty, created_by=created_by,
        )

    if request:

        create_audit_log(
            user=created_by,
            action="create",
            model_name="Sales",
            object_id=sale.id,
            description=(f"Created Sale {sale.id} " f"Amount: {sale.total_amount}"),
            request=request,
        )

    return sale


# =====================================================
# UPDATE SALES TOTALS
# =====================================================


@transaction.atomic
def update_sales_totals(sale, request=None):

    # =====================================================
    # LOCK SALE
    # =====================================================

    try:
        sale = Sales.objects.select_for_update().get(id=sale.id)
    except Sales.DoesNotExist:
        raise ValueError("Sales invoice not found.")

    check_subscription_write_access(sale.retailer)


    # =====================================================
    # CALCULATE ITEM TOTAL
    # =====================================================

    items = SalesItem.objects.filter(sales=sale)

    total_amount = Decimal("0.00")

    for item in items:

        total_amount += get_decimal(item.amount, "item amount")

    # =====================================================
    # RECALCULATE SALE TOTALS
    # =====================================================

    discount = get_decimal(sale.discount, "sale discount")

    paid_amount = get_decimal(sale.paid_amount, "paid amount")

    if discount < 0 or discount > total_amount:
        raise ValueError("Sale discount is invalid for the current item total.")

    if paid_amount < 0:
        raise ValueError("Paid amount cannot be negative.")

    net_amount = max(Decimal("0.00"), total_amount - discount)

    due_amount, payment_status = calculate_payment_status(net_amount, paid_amount)

    old_amount = sale.total_amount

    sale.total_amount = total_amount
    sale.net_amount = net_amount
    sale.due_amount = due_amount
    sale.payment_status = payment_status

    sale.save(
        update_fields=[
            "total_amount",
            "net_amount",
            "due_amount",
            "payment_status",
        ]
    )

    # =====================================================
    # AUDIT LOG
    # =====================================================

    if request:

        create_audit_log(
            user=request.user,
            action="update",
            model_name="Sales",
            object_id=sale.id,
            description=(
                f"Updated Sale Totals from {old_amount} " f"to {sale.total_amount}"
            ),
            request=request,
        )

    return sale
