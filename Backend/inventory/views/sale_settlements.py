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
from inventory.models import (
    Receipt,
    Sales,
    SalesReturn,
    SalesReturnItem,
    StockBatch,
    StockTransaction,
    StockTransactionItem,
)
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
        raise serializers.ValidationError("Only completed invoices can receive payments.") from error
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

        # Allocate the invoice discount across lines and units, rounding only cumulative shares.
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
        reason = data["reason"]
        disposition = "Restocked" if data["restock"] else "Not restocked"
        record = SalesReturn.objects.create(
            **scope,
            sales=sale,
            status=next_state(RETURN, "DRAFT", "complete"),
            total_amount=amount,
            refund_amount=refund,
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
        return record
