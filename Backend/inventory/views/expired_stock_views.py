from datetime import timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError as ModelError
from django.db import transaction
from django.db.models import Q, Value
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from branches.mixins import BranchFilterMixin
from config.pagination import paginate
from inventory.access import check_inventory_write
from inventory.models import (
    ExpiredStockAction,
    ExpiryDamage,
    StockBatch,
    StockTransaction,
    StockTransactionItem,
)
from inventory.services.supplier_return_service import post_supplier_return


class ActionForm(serializers.Serializer):
    batch = serializers.IntegerField(min_value=1)
    action = serializers.ChoiceField(choices=["dispose", "return"])
    quantity = serializers.IntegerField(min_value=1)
    credit = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0"), default=Decimal("0")
    )
    notes = serializers.CharField(max_length=255)
    unit_cost = serializers.DecimalField(max_digits=10, decimal_places=2)
    # Reject a stale confirmation if someone else already removed units.
    available = serializers.IntegerField(min_value=1)


def record_disposal(batch, quantity, notes, user):
    scope = dict(retailer=batch.retailer, branch=batch.branch, created_by=user)
    loss = ExpiryDamage.objects.create(
        **scope,
        product=batch.product,
        batch=batch,
        expiry_date=batch.expiry_date,
        issue_type="EXPIRY",
        quantity=quantity,
        unit_price=batch.purchase_price,
        remarks=notes,
    )
    batch.quantity -= quantity
    batch.available_qty -= quantity
    batch.save(update_fields=["quantity", "available_qty", "updated_at"])
    movement = StockTransaction.objects.create(
        **scope,
        transaction_type="EXPIRY",
        reference_no=f"EXP-{loss.pk}",
        total_amount=loss.total_loss,
        remarks=notes,
    )
    StockTransactionItem.objects.create(
        **scope,
        transaction=movement,
        product=batch.product,
        batch=batch,
        movement_type="OUT",
        qty=quantity,
        purchase_price=batch.purchase_price,
        sale_price=batch.sale_price,
        expiry_date=batch.expiry_date,
        available_after=batch.available_qty,
    )
    return loss


class ExpiredStockView(BranchFilterMixin, APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        today = timezone.localdate()
        section = request.query_params.get("section", "expired")
        search = request.query_params.get("search", "").strip()
        if section == "history":
            return self.loss_history(request, search)

        batches = self.filter_queryset_by_user(
            StockBatch.objects.filter(available_qty__gt=0)
        )
        batches = batches.select_related("product", "supplier", "branch")
        if search:
            batches = batches.filter(
                Q(batch_no__icontains=search) | Q(product__name__icontains=search)
            )
        if section == "expired":
            batches = batches.filter(expiry_date__lt=today)
        elif section in ("7", "30", "60", "90"):
            batches = batches.filter(
                expiry_date__range=(today, today + timedelta(days=int(section)))
            )
        else:
            raise serializers.ValidationError("Unknown expiry filter.")
        rows, meta = paginate(request, batches, always=True)
        data = [
            {
                "id": batch.pk,
                "product": batch.product.name,
                "batch": batch.batch_no,
                "branch": batch.branch.name,
                "supplier": batch.supplier.name if batch.supplier else None,
                "expiry": batch.expiry_date,
                "days": (batch.expiry_date - today).days,
                "quantity": batch.available_qty,
                "unit_cost": batch.purchase_price,
                "cost": batch.available_qty * batch.purchase_price,
            }
            for batch in rows
        ]
        return Response({**meta, "data": data})

    def loss_history(self, request, search):
        actions = self.filter_queryset_by_user(ExpiredStockAction.objects.all())
        # A confirmed disposal already has an action. Include only standalone losses here.
        losses = self.filter_queryset_by_user(
            ExpiryDamage.objects.filter(expiredstockaction__isnull=True)
        )
        if search:
            match = Q(batch__batch_no__icontains=search) | Q(
                batch__product__name__icontains=search
            )
            actions = actions.filter(match)
            losses = losses.filter(match)

        # Merge the two timelines before pagination, then fetch details for this page only.
        def timeline(records, source):
            return (
                records.order_by()
                .annotate(source=Value(source))
                .values_list("id", "created_at", "source")
            )

        entries = timeline(actions, "action").union(timeline(losses, "loss"), all=True)
        entries = entries.order_by("-created_at", "-id", "source")
        page, meta = paginate(request, entries, always=True)
        action_ids = [pk for pk, _, source in page if source == "action"]
        loss_ids = [pk for pk, _, source in page if source == "loss"]
        actions = actions.select_related(
            "batch__product",
            "batch__supplier",
            "branch",
            "created_by",
            "supplier_return__supplier",
        )
        losses = losses.select_related(
            "batch__supplier", "product", "branch", "created_by"
        )
        action_rows = actions.in_bulk(action_ids)
        loss_rows = losses.in_bulk(loss_ids)
        data = [
            (
                self.history_row(action_rows[pk])
                if source == "action"
                else self.loss_row(loss_rows[pk])
            )
            for pk, _, source in page
        ]
        return Response({**meta, "data": data})

    @staticmethod
    def loss_row(row):
        return {
            "id": f"loss-{row.pk}",
            "product": row.product.name,
            "branch": row.branch.name if row.branch else None,
            "batch": row.batch.batch_no,
            "expiry": row.expiry_date or row.batch.expiry_date,
            "quantity": row.quantity,
            "action": "Damaged" if row.issue_type == "DAMAGE" else "Expired",
            "notes": row.remarks,
            "reference": f"{row.issue_type}-{row.pk}",
            "supplier": row.batch.supplier.name if row.batch.supplier_id else None,
            "cost": row.total_loss,
            "credit": 0,
            "loss": row.total_loss,
            "date": row.created_at,
            "user": row.created_by.username if row.created_by else None,
        }

    @staticmethod
    def history_row(row):
        record = row.supplier_return
        supplier = record.supplier if record else row.batch.supplier
        return {
            "id": row.pk,
            "product": row.batch.product.name,
            "branch": row.branch.name,
            "batch": row.batch.batch_no,
            "expiry": row.expiry_date,
            "quantity": row.quantity,
            "action": "Returned" if record else "Disposed",
            "notes": row.notes,
            "reference": record.return_no if record else f"EXP-{row.disposal_id}",
            "supplier": supplier.name if supplier else None,
            "cost": row.cost,
            "credit": row.credit,
            "loss": row.cost - row.credit,
            "date": row.created_at,
            "user": row.created_by.username if row.created_by else None,
        }

    @transaction.atomic
    def post(self, request):
        user = request.user
        check_inventory_write(user)
        form = ActionForm(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        batches = self.filter_queryset_by_user(StockBatch.objects.select_for_update())
        batch = get_object_or_404(
            batches,
            pk=data["batch"],
            retailer=user.retailer,
            branch__is_active=True,
            branch__deleted_at=None,
        )
        qty = data["quantity"]
        cost = qty * batch.purchase_price
        credit = data["credit"]
        if batch.expiry_date >= timezone.localdate():
            raise serializers.ValidationError("This batch has not expired.")
        if data["unit_cost"] != batch.purchase_price:
            raise serializers.ValidationError(
                "Purchase price changed. Refresh the stock list and check the cost."
            )
        if batch.available_qty != data["available"] or qty > batch.available_qty:
            raise serializers.ValidationError(
                "Quantity unavailable. Refresh the stock list and try again."
            )
        if credit > cost:
            raise serializers.ValidationError(
                "Supplier credit cannot exceed the returned stock cost."
            )

        action = ExpiredStockAction(
            batch=batch,
            retailer=batch.retailer,
            branch=batch.branch,
            expiry_date=batch.expiry_date,
            quantity=qty,
            cost=cost,
            credit=credit,
            notes=data["notes"],
            created_by=user,
        )
        try:
            if data["action"] == "return":
                if not batch.supplier_id:
                    raise serializers.ValidationError("This batch has no supplier.")
                details = {"return_condition": "EXPIRED", "remarks": data["notes"]}
                action.supplier_return = post_supplier_return(
                    user, batch, qty, details, credit
                )
            else:
                if credit:
                    raise serializers.ValidationError(
                        "Disposals cannot include supplier credit."
                    )
                action.disposal = record_disposal(batch, qty, data["notes"], user)
            action.full_clean(exclude=["disposal", "supplier_return"])
            action.save()
        except (ValueError, ModelError) as exc:
            raise serializers.ValidationError(str(exc)) from exc
        return Response(self.history_row(action), status=201)
