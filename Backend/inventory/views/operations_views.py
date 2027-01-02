from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from config.pagination import paginate
from inventory.access import active_branches, check_inventory_write
from branches.models import Branch
from inventory.models import ReportSchedule, CashDay, PurchaseOrder, StockCount, OrderSchedule
from inventory.services import operations_service as ops


class ReorderLine(serializers.Serializer):
    product_id = serializers.IntegerField(min_value=1)
    loose = serializers.BooleanField()
    supplier_id = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1, max_value=10000000)
    available = serializers.IntegerField(min_value=0)
    price = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)


class CountInput(serializers.Serializer):
    id = serializers.IntegerField(min_value=1)
    expected = serializers.IntegerField(min_value=0)
    available = serializers.IntegerField(min_value=0)
    counted = serializers.IntegerField(min_value=0, max_value=10000000)


class CashInput(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0)
    refunds = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=0, default=0
    )
    date = serializers.DateField()


def branch_scope(user, params):
    if not user.retailer_id or user.role not in ("superadmin", "admin"):
        raise PermissionDenied()
    branches = active_branches(user.retailer).order_by("name")
    if user.role == "admin":
        branches = branches.filter(pk=user.branch_id)
    options = list(branches.values("id", "name"))
    selected = params.get("branch") or user.branch_id
    if selected and not str(selected).isdecimal():
        raise ValidationError("Invalid branch.")
    branch = branches.filter(pk=selected).first() if selected else branches.first()
    if not branch:
        raise PermissionDenied("Choose an active branch in your account.")
    return {"retailer": user.retailer, "branch": branch}, options


def table(section, scope, today):
    if section == "health":
        return []
    if section == "payments":
        rows = [dict(date=timezone.localdate(r.created_at), bill=r.reference_no,
                     entry=r.receipt_no, method=r.payment_method, amount=r.paid_amount,
                     kind="Collection") for r in ops.Receipt.objects.filter(**scope)]
        for bill in ops.Payment.objects.filter(**scope).prefetch_related("transactions"):
            opening = bill.paid_amount
            for entry in bill.transactions.all():
                value = entry.amount if entry.transaction_type == "PAYMENT" else -entry.amount
                opening -= value
                rows.append(dict(date=timezone.localdate(entry.transaction_date),
                                 bill=bill.reference_no or bill.payment_no, reference=bill.remarks,
                                 entry=entry.transaction_no, method=entry.payment_method,
                                 amount=value, kind=entry.transaction_type))
            if opening > 0:
                rows.append(dict(date=timezone.localdate(bill.created_at),
                                 bill=bill.reference_no or bill.payment_no, reference=bill.remarks,
                                 entry=bill.payment_no, method=bill.payment_method,
                                 amount=opening, kind="Opening payment"))
        return sorted(rows, key=lambda row: row["date"], reverse=True)
    if section == "expiry":
        return ops.expiry_alerts(scope, today)
    if section == "slow":
        return ops.slow_stock(scope, today)
    if section == "prices":
        return ops.supplier_prices(scope)
    if section == "dues":
        return ops.reminders(scope, today)
    if section == "count":
        return [
            dict(
                id=b.pk,
                product=str(b.product),
                batch=b.batch_no,
                expiry=b.expiry_date,
                unit=ops.unit(b.loose_sale_allowed),
                expected=b.quantity,
                available=b.available_qty,
            )
            for b in ops.batches(scope)
        ]
    if section == "history":
        counts = StockCount.objects.filter(**scope).select_related(
            "batch__product", "created_by"
        )
        return [
            dict(
                id=c.pk,
                product=str(c.batch.product),
                batch=c.batch.batch_no,
                expected=c.expected,
                counted=c.counted,
                difference=c.counted - c.expected,
                staff=c.created_by.username,
                date=timezone.localdate(c.created_at),
            )
            for c in counts.order_by("-pk")
        ]
    if section == "orders":
        orders = PurchaseOrder.objects.filter(**scope).select_related(
            "supplier", "product"
        )
        return [
            dict(
                id=o.pk,
                number=f"PO-{o.order_number or o.pk}",
                date=timezone.localdate(o.created_at),
                supplier=o.supplier.name,
                product=str(o.product),
                unit=ops.unit(o.loose),
                quantity=o.quantity,
                price=o.price,
                total=o.price * o.quantity,
                status=o.status,
            )
            for o in orders.order_by("-pk")
        ]
    if section == "cash":
        return [
            dict(
                date=d.date,
                opening=d.opening,
                expected=d.expected,
                counted=d.counted,
                difference=d.counted - d.expected if d.closed_at else None,
                status="Closed" if d.closed_at else "Open",
            )
            for d in CashDay.objects.filter(**scope).order_by("-date")
        ]
    raise ValidationError("Unknown section.")


def save_cash(scope, user, action, payload):
    form = CashInput(data=payload)
    form.is_valid(raise_exception=True)
    data = form.validated_data
    days = CashDay.objects.select_for_update().filter(**scope)
    if action == "open":
        if (
            data["date"] != timezone.localdate()
            or days.filter(date=data["date"]).exists()
            or days.filter(closed_at=None).exists()
        ):
            raise ValidationError(
                "Refresh the register and close any open cash day first."
            )
        CashDay.objects.create(
            **scope, date=data["date"], opening=data["amount"], created_by=user
        )
        return "Cash day opened."
    day = days.filter(date=data["date"], closed_at=None).first()
    if not day:
        raise ValidationError("Open the cash day first.")
    summary = ops.cash_summary(scope, day.date)
    if data["refunds"] > summary["refund_total"]:
        raise ValidationError("Cash refunds exceed recorded refunds.")
    day.closing_summary = {key: str(value) for key, value in summary.items() if value is not None}
    day.closing_summary["counters"] = [
        {"counter": row["counter"], "amount": str(row["amount"])} for row in summary["counters"]
    ]
    day.closing_summary["opened"] = True
    day.refunds = data["refunds"]
    day.expected = summary["before_refunds"] - day.refunds
    day.counted = data["amount"]
    day.closed_at = timezone.now()
    day.closed_by = user
    day.save()
    return "Cash day closed."


class OperationsView(APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        scope, branches = branch_scope(request.user, request.query_params)
        section = request.query_params.get("section", "expiry")
        today = timezone.localdate()
        if section == "reorder":
            rows, suppliers, pending = ops.reorder_options(scope)
            if request.user.role == "superadmin":
                from inventory.services.stock_insights_service import transfer_options
                transfer_options(scope, rows)
            return Response(dict(data=list(rows.values()), suppliers=suppliers, pending=pending,
                                 branches=branches, branch=scope["branch"].pk))
        rows = table(section, scope, today)
        window = request.query_params.get("window")
        if section == "expiry" and window:
            rows = [row for row in rows if row["alert"] == window]
        search = request.query_params.get("search", "").strip().lower()
        if search:
            rows = [
                row
                for row in rows
                if any(search in str(value).lower() for value in row.values())
            ]
        page, info = paginate(request, rows, always=True)
        result = dict(data=page, **info, branches=branches, branch=scope["branch"].pk)
        if section == "health":
            from inventory.services.trade_insights_service import performance
            owner = request.user.role == "superadmin"
            result["health"] = performance(scope, today.replace(day=1), today, owner)
            result["health"]["expiry"] = len(ops.expiry_alerts(scope, today))
            if owner:
                result["schedule"] = ReportSchedule.objects.filter(**scope).values(
                    "daily", "monthly", "last_daily", "last_monthly").first() or {}
                result["email"] = scope["retailer"].email
        if section == "orders":
            result["automatic"] = OrderSchedule.objects.filter(**scope, enabled=True).exists()
        if section == "cash":
            open_day = CashDay.objects.filter(**scope, closed_at=None).first()
            result["cash"] = ops.cash_summary(
                scope, open_day.date if open_day else today
            )
        return Response(result)

    @transaction.atomic
    def post(self, request):
        scope, _ = branch_scope(request.user, request.data)
        check_inventory_write(request.user)
        branch = scope["branch"]
        Branch.objects.select_for_update().get(pk=branch.pk)
        action = request.data.get("action")
        if action == "schedule":
            if request.user.role != "superadmin":
                raise PermissionDenied()
            frequency = serializers.ChoiceField(choices=["daily", "monthly"]).run_validation(
                request.data.get("frequency"))
            enabled = serializers.BooleanField().run_validation(request.data.get("enabled"))
            ReportSchedule.objects.update_or_create(**scope, defaults={
                "created_by": request.user, frequency: enabled})
            return Response({"message": "Email schedule updated."})
        if action == "count":
            form = CountInput(data=request.data)
            form.is_valid(raise_exception=True)
            message = ops.verify_stock(scope, request.user, form.validated_data)
        elif action == "reorder":
            if not request.data.get("branch"):
                raise ValidationError("Select a branch.")
            lines = ReorderLine(many=True, data=request.data.get("items"), allow_empty=False)
            lines.is_valid(raise_exception=True)
            status = serializers.ChoiceField(choices=["Draft", "Ordered"]).run_validation(
                request.data.get("status")
            )
            message = ops.create_orders(scope, request.user, lines.validated_data, status)
        elif action == "generate":
            message = ops.generate_orders(scope, request.user)
        elif action in ("enable", "disable"):
            OrderSchedule.objects.update_or_create(**scope, defaults={
                "created_by": request.user, "enabled": action == "enable"})
            message = "Daily order generation updated."
        elif action in ("Ordered", "Cancelled", "Received"):

            key = serializers.IntegerField(min_value=1).run_validation(
                request.data.get("id")
            )
            order = (
                PurchaseOrder.objects.select_for_update()
                .filter(**scope, pk=key, status="Ordered" if action == "Received" else "Draft")
                .first()
            )
            if not order:
                raise ValidationError("Order status changed. Refresh and try again.")
            changes = {"status": action}
            if action == "Ordered":
                changes["ordered_at"] = timezone.now()
            elif action == "Received":
                changes["received_at"] = timezone.now()
            if order.order_number:
                PurchaseOrder.objects.filter(
                    **scope, order_number=order.order_number, supplier=order.supplier,
                    status=order.status,
                ).update(**changes)
            else:
                PurchaseOrder.objects.filter(pk=order.pk).update(**changes)
            message = f"PO-{order.order_number or order.pk} marked {action.lower()}."
        elif action in ("open", "close"):
            message = save_cash(scope, request.user, action, request.data)
        else:
            raise ValidationError("Invalid action.")
        return Response({"message": message})
