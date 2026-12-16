from inventory.fsm import RETURN, next_state
from decimal import Decimal

from django.core.exceptions import ValidationError as ModelError
from django.db import transaction
from rest_framework import serializers
from rest_framework.generics import ListCreateAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from branches.mixins import BranchFilterMixin
from inventory.access import check_inventory_write
from inventory.models import (
    Payment,
    PurchaseReturn,
    PurchaseReturnItem,
    StockBatch,
    StockTransaction,
    StockTransactionItem,
)
from inventory.models.constants import PAYMENT_METHOD, RETURN_CONDITION
from inventory.serializers.purchase_return_serializers import PurchaseReturnSerializer
from inventory.serializers.stock_transaction_serializers import (
    StockTransactionSerializer,
)
from inventory.services.purchase_return_item_service import process_purchase_return_item
from inventory.services.purchase_service import (
    create_purchase,
    validate_purchase_supplier,
)
from masters.models import Product, Supplier


class PurchaseLine(serializers.Serializer):
    product = serializers.IntegerField(min_value=1)
    batch_no = serializers.CharField(max_length=50)
    expiry_date = serializers.DateField()
    manufacture_date = serializers.DateField(required=False, allow_null=True)
    qty = serializers.IntegerField(min_value=1)
    free_qty = serializers.IntegerField(min_value=0, default=0)
    purchase_price = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0.01")
    )
    sale_price = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0")
    )
    mrp = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0.01")
    )


class PurchaseInput(serializers.Serializer):
    branch = serializers.IntegerField(min_value=1)
    supplier = serializers.IntegerField(min_value=1)
    reference_no = serializers.CharField(max_length=50)
    remarks = serializers.CharField(required=False, allow_blank=True)
    payment_method = serializers.ChoiceField(choices=PAYMENT_METHOD)
    items = PurchaseLine(many=True, allow_empty=False)


class ReturnInput(serializers.Serializer):
    batch = serializers.IntegerField(min_value=1)
    qty = serializers.IntegerField(min_value=1)
    return_condition = serializers.ChoiceField(choices=RETURN_CONDITION)
    remarks = serializers.CharField(max_length=255)


class PurchaseListCreateView(BranchFilterMixin, ListCreateAPIView):
    permission_classes = [IsAuthenticated, IsAdmin]
    serializer_class = StockTransactionSerializer
    queryset = (
        StockTransaction.objects.filter(transaction_type="PURCHASE")
        .select_related(
            "branch",
            "supplier",
        )
        .prefetch_related("items__product", "items__batch")
    )

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        user = request.user
        check_inventory_write(user)
        form = PurchaseInput(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        supplier = (
            Supplier.objects.select_for_update()
            .filter(
                retailer=user.retailer,
                pk=data["supplier"],
            )
            .first()
        )
        if not supplier:
            raise serializers.ValidationError("Select a supplier from your retailer.")
        branch = supplier.branches.filter(
            pk=data["branch"], retailer=user.retailer
        ).first()
        if not branch:
            raise serializers.ValidationError(
                "The supplier is not assigned to this branch."
            )
        if self.queryset.filter(
            retailer=user.retailer,
            supplier=supplier,
            branch=branch,
            reference_no__iexact=data["reference_no"],
        ).exists():
            raise serializers.ValidationError(
                "This supplier invoice already exists for this branch."
            )
        products = Product.objects.filter(retailer=user.retailer).in_bulk(
            [item["product"] for item in data["items"]]
        )
        for item in data["items"]:
            item["product"] = products.get(item["product"])
        try:
            purchase = create_purchase(
                retailer=user.retailer,
                created_by=user,
                supplier=supplier,
                branch=branch,
                items=data["items"],
                remarks=data.get("remarks"),
            )
            purchase.reference_no = data["reference_no"]
            purchase.save(update_fields=["reference_no"])
            Payment.objects.create(
                retailer=user.retailer,
                branch=branch,
                supplier=supplier,
                created_by=user,
                amount=purchase.total_amount,
                payment_method=data["payment_method"],
                reference_no=purchase.transaction_no,
                remarks=data["reference_no"],
            )
        except (ValueError, ModelError) as exc:
            raise serializers.ValidationError(str(exc)) from exc
        return Response(self.get_serializer(purchase).data, status=201)


class PostPurchaseReturnView(BranchFilterMixin, APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    @transaction.atomic
    def post(self, request):
        user = request.user
        check_inventory_write(user)
        form = ReturnInput(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        batch = (
            self.filter_queryset_by_user(StockBatch.objects.select_for_update())
            .filter(
                pk=data["batch"],
                retailer=user.retailer,
                branch__is_active=True,
                branch__deleted_at=None,
            )
            .first()
        )
        if not batch or not batch.supplier_id:
            raise serializers.ValidationError(
                "Choose a supplier batch from an active branch."
            )
        qty = data["qty"]
        if qty > batch.available_qty:
            raise serializers.ValidationError(
                "Return quantity exceeds available stock."
            )
        scope = dict(retailer=user.retailer, branch=batch.branch, created_by=user)
        try:
            validate_purchase_supplier(user.retailer, batch.branch, batch.supplier)
            record = PurchaseReturn.objects.create(
                **scope,
                supplier=batch.supplier,
                remarks=data["remarks"],
            )
            item = PurchaseReturnItem.objects.create(
                **scope,
                purchase_return=record,
                product=batch.product,
                batch=batch,
                unit_price=batch.purchase_price,
                qty=qty,
                return_condition=data["return_condition"],
            )
            process_purchase_return_item(item)
            record.refresh_from_db()
            record.status = next_state(RETURN, record.status, "complete")
            record.save(update_fields=["status", "updated_at"])
            movement = StockTransaction.objects.create(
                **scope,
                transaction_type="PURCHASE_RETURN",
                reference_no=record.return_no,
                supplier=batch.supplier,
                total_amount=record.total_amount,
                remarks=record.remarks,
            )
            batch.refresh_from_db()
            StockTransactionItem.objects.create(
                **scope,
                transaction=movement,
                product=batch.product,
                batch=batch,
                movement_type="OUT",
                qty=qty,
                purchase_price=batch.purchase_price,
                sale_price=batch.sale_price,
                expiry_date=batch.expiry_date,
                available_after=batch.available_qty,
            )
        except (ValueError, ModelError) as exc:
            raise serializers.ValidationError(str(exc)) from exc
        return Response(PurchaseReturnSerializer(record).data, status=201)
