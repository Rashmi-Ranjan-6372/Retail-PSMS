from inventory.fsm import INVOICE, RETURN, next_state
from decimal import Decimal, ROUND_UP

from django.core.exceptions import ValidationError as ModelError
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from branches.mixins import BranchFilterMixin
from inventory.access import check_inventory_write
from racks.returns import place_return
from racks.picking import pick_locations
from inventory.models import (
    Receipt,
    Sales,
    SalesReturn,
    SalesReturnItem,
    StockBatch,
    StockTransaction,
    StockTransactionItem,
)
from inventory.services.sales_service import allocate_fefo, create_sale
from inventory.models.constants import PAYMENT_METHOD
from inventory.serializers.receipt_serializers import ReceiptSerializer
from inventory.serializers.sales_return_serializers import SalesReturnSerializer


class CollectionInput(serializers.Serializer):
    sales = serializers.IntegerField(min_value=1)
    paid_amount = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0.01")
    )
    payment_method = serializers.ChoiceField(choices=PAYMENT_METHOD)
    remarks = serializers.CharField(max_length=255, required=False, allow_blank=True)


class ReturnInput(serializers.Serializer):
    sales = serializers.IntegerField(min_value=1)
    item = serializers.IntegerField(min_value=1)
    qty = serializers.IntegerField(min_value=1)
    reason = serializers.CharField(max_length=255)
    restock = serializers.BooleanField(default=False)


class InvoiceAction(BranchFilterMixin, APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    @transaction.atomic
    def post(self, request):
        check_inventory_write(request.user)
        form = self.input_class(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        invoices = Sales.objects.select_for_update().filter(
            retailer=request.user.retailer,
            status="COMPLETED",
            is_deleted=False,
            branch__is_active=True,
            branch__deleted_at__isnull=True,
        )
        sale = self.filter_queryset_by_user(invoices).filter(pk=data["sales"]).first()
        if not sale:
            raise serializers.ValidationError(
                "Choose a completed invoice from an active branch."
            )
        scope = dict(
            retailer=sale.retailer, branch=sale.branch, created_by=request.user
        )
        try:
            result = self.apply(sale, data, scope)
        except ModelError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        if isinstance(result, Response):
            return result
        return Response(self.output_class(result).data, status=201)


class CollectReceiptView(InvoiceAction):
    input_class = CollectionInput
    output_class = ReceiptSerializer

    def apply(self, sale, data, scope):
        return collect_payment(sale, data, scope)


def collect_payment(sale, data, scope):
    try:
        next_state(INVOICE, sale.status, "collect")
    except ValueError as error:
        raise serializers.ValidationError(
            "Only completed invoices can receive payments."
        ) from error
    due = sale.outstanding
    paid = data["paid_amount"]
    if not sale.customer_id or paid > due:
        raise serializers.ValidationError(
            "Select a customer invoice and pay no more than the balance due."
        )
    sale.paid_amount += paid
    sale._settling = True
    try:
        sale.save(
            update_fields=["paid_amount", "due_amount", "payment_status", "updated_at"]
        )
    finally:
        sale._settling = False
    return Receipt.objects.create(
        **scope,
        customer=sale.customer,
        reference_no=sale.invoice_no,
        amount=due,
        paid_amount=paid,
        payment_method=data["payment_method"],
        remarks=data.get("remarks"),
    )


class PostSalesReturnView(InvoiceAction):
    input_class = ReturnInput
    output_class = SalesReturnSerializer

    def apply(self, sale, data, scope):
        sale.validate_return_window()
        line = sale.items.filter(
            pk=data["item"], retailer=sale.retailer, branch=sale.branch
        ).first()
        if not line:
            raise serializers.ValidationError("Select an item on this invoice.")
        batch = StockBatch.objects.select_for_update().get(
            pk=line.batch_id,
            retailer=sale.retailer,
            branch=sale.branch,
            product=line.product,
        )
        previous = list(
            SalesReturnItem.objects.filter(
                sales_return__sales=sale,
                sales_return__status="COMPLETED",
                batch=batch,
            )
        )
        returned = sum(item.qty for item in previous)
        qty = data["qty"]
        if returned + qty > line.qty:
            raise serializers.ValidationError(
                "This quantity exceeds the units left to return."
            )
        if data["restock"] and (
            batch.expiry_date < timezone.localdate() or not batch.product.is_active
        ):
            raise serializers.ValidationError(
                "Expired or inactive products cannot be returned to available stock."
            )

        penny = Decimal("0.01")
        before = sum(item.amount for item in sale.items.filter(pk__lt=line.pk))

        def share(amount):
            if not sale.total_amount:
                return Decimal("0.00")
            return (amount * sale.net_amount / sale.total_amount).quantize(penny)

        line_total = share(before + line.amount) - share(before)
        cumulative = (line_total * (qty + returned) / line.qty).quantize(penny)
        amount = cumulative - sum(item.amount for item in previous)
        if amount < 0:
            raise serializers.ValidationError(
                "Previous returns exceed this item's value."
            )
        refund = max(amount - sale.outstanding, Decimal("0.00"))
        credit = Decimal("0.00")
        if "replacement" in data:
            quote = exchange_quote(sale, data, amount, refund, returned)
            if "review" not in data:
                return Response({"review": quote})
            if data["review"] != quote:
                raise serializers.ValidationError(
                    "The return or replacement changed. Review the exchange again."
                )
            credit = Decimal(quote["credit"])
            refund -= credit

        reason = data["reason"]
        disposition = "Restocked" if data["restock"] else "Not restocked"
        record = SalesReturn.objects.create(
            **scope,
            sales=sale,
            status=next_state(RETURN, "DRAFT", "complete"),
            total_amount=amount,
            refund_amount=refund,
            exchange_credit=credit,
            remarks=f"{disposition} · {reason}",
        )
        unit = max(line.unit_price, (amount / qty).quantize(penny, rounding=ROUND_UP))
        SalesReturnItem.objects.create(
            **scope,
            sales_return=record,
            product=line.product,
            batch=batch,
            qty=qty,
            unit_price=unit,
            discount=unit * qty - amount,
            reason=reason,
        )
        if "replacement" in data:
            save_replacement(record, data, quote, scope, self.request)
            # The replacement may have used the same stock batch.
            batch.refresh_from_db()
        if data["restock"]:
            batch.quantity += qty
            batch.available_qty += qty
            batch.save(update_fields=["quantity", "available_qty", "updated_at"])
            movement = StockTransaction.objects.create(
                **scope,
                transaction_type="SALES_RETURN",
                customer=sale.customer,
                reference_no=record.return_no,
                total_amount=amount,
                remarks=reason,
            )
            StockTransactionItem.objects.create(
                **scope,
                transaction=movement,
                product=batch.product,
                batch=batch,
                movement_type="IN",
                qty=qty,
                purchase_price=batch.purchase_price,
                sale_price=line.unit_price,
                expiry_date=batch.expiry_date,
                available_after=batch.available_qty,
            )
        place_return(
            record=record,
            batch=batch,
            quantity=qty,
            previous=returned,
            restock=data["restock"],
        )
        return record


class ReplacementInput(serializers.Serializer):
    product = serializers.IntegerField(min_value=1)
    qty = serializers.IntegerField(min_value=1)
    loose_sale_allowed = serializers.BooleanField(default=False)


class ExchangeInput(ReturnInput):
    replacement = ReplacementInput()
    payment_method = serializers.ChoiceField(choices=PAYMENT_METHOD)
    review = serializers.DictField(required=False)


class ExchangeView(PostSalesReturnView):
    input_class = ExchangeInput


def exchange_quote(sale, data, amount, available, returned):
    """Recalculate the review under stock and invoice locks on confirmation."""
    try:
        parts, batches = allocate_fefo(
            sale.retailer, sale.branch, [data["replacement"]]
        )
    except ValueError as error:
        raise serializers.ValidationError(str(error)) from error
    price = sum(part["qty"] * part["sale_price"] for part in parts)
    credit = min(available, price)
    return {
        "sales": sale.pk,
        "item": data["item"],
        "qty": data["qty"],
        "returned": returned,
        "replacement": dict(data["replacement"]),
        "restock": data["restock"],
        "payment_method": data["payment_method"],
        "value": str(amount),
        "debt_reduction": str(amount - available),
        "price": str(price),
        "credit": str(credit),
        "collect": str(price - credit),
        "refund": str(available - credit),
        "batches": [
            {
                "id": part["batch"],
                "name": batches[part["batch"]].batch_no,
                "picks": pick_locations(batches[part["batch"]], part["qty"]),
                "qty": part["qty"],
                "price": str(part["sale_price"]),
            }
            for part in parts
        ],
    }


def save_replacement(record, data, quote, scope, request):
    original = record.sales
    method = data["payment_method"]
    collected = Decimal(quote["collect"])
    remarks = f"Exchange for {original.invoice_no}"
    if not original.customer_id and collected:
        remarks = f"Walk-in · {method} · {remarks}"
    try:
        invoice = create_sale(
            **scope,
            customer=original.customer,
            items=[data["replacement"]],
            paid_amount=Decimal(quote["price"]),
            remarks=remarks,
            request=request,
        )
    except ValueError as error:
        raise serializers.ValidationError(str(error)) from error
    if invoice.net_amount != Decimal(quote["price"]):
        raise serializers.ValidationError(
            "The replacement price changed. Review the exchange again."
        )
    record.replacement_sale = invoice
    record.save(update_fields=["replacement_sale"])
    if original.customer_id and collected:
        Receipt.objects.create(
            **scope,
            customer=original.customer,
            reference_no=invoice.invoice_no,
            amount=collected,
            paid_amount=collected,
            payment_method=method,
            remarks=remarks,
        )
