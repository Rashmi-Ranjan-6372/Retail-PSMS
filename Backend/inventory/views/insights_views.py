from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from inventory.access import active_branches, check_inventory_write
from inventory.models import LostSale, MonthlyGoal
from inventory.services import stock_insights_service as stock, trade_insights_service as trade
from inventory.services.operations_service import reorder_options
from inventory.views.operations_views import branch_scope


class DemandInput(serializers.Serializer):
    product = serializers.CharField(max_length=160)
    quantity = serializers.IntegerField(min_value=1, max_value=1000000)
    unit = serializers.ChoiceField(choices=["pack", "piece"])


class GoalInput(serializers.Serializer):
    sales = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=1)
    profit = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=1)


def report(scope, params, owner):
    today = timezone.localdate()
    month = today.replace(day=1)
    section = params.get("section", "summary")
    if section in ("comparison", "goals", "transfers") and not owner:
        raise PermissionDenied()
    if section in ("runway", "expiry", "returns", "dead"):
        return stock.stock_review(scope, section, owner)
    if section == "recall":
        return stock.recall(scope, params.get("batch", "").strip())
    if section == "transfers":
        rows, _, _ = reorder_options(scope)
        stock.transfer_options(scope, rows)
        return [dict(product=r["product"], unit=r["unit"], available=r["available"],
                     suggested=r["quantity"], source=r["transfer_from"], transfer=r["transfer_qty"],
                     pending_order=r["pending"] or "—") for r in rows.values() if r.get("transfer_qty")]
    if section == "prices":
        product = serializers.IntegerField(min_value=1).run_validation(params.get("product"))
        return trade.price_history(scope, product)
    if section == "timeline":
        customer = serializers.IntegerField(min_value=1).run_validation(params.get("customer"))
        return trade.timeline(scope, customer)
    if section == "suppliers":
        return trade.suppliers(scope)
    if section == "lost":
        return LostSale.objects.filter(**scope).order_by("-created_at").values("created_at", "product", "quantity", "unit")
    if section == "comparison":
        return [trade.performance(dict(scope, branch=branch), month, today, True)
                for branch in active_branches(scope["retailer"]).order_by("name")]
    if section == "daily":
        day = serializers.DateField().run_validation(params.get("day", today))
        if day > today:
            raise ValidationError("Select today or an earlier date.")
        return [trade.performance(scope, day, day, owner)]
    if section == "summary":
        return [trade.performance(scope, month, today, owner)]
    if section == "leakage":
        return trade.leakage(scope, month, today)
    if section == "heatmap":
        return trade.heatmap(scope, today)
    if section == "goals":
        return trade.goals(scope, today)
    raise ValidationError("Unknown report.")


class InsightsView(APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        scope, branches = branch_scope(request.user, request.query_params)
        rows = report(scope, request.query_params, request.user.role == "superadmin")
        return Response(dict(rows=rows, branches=branches, branch=scope["branch"].pk,
                             today=timezone.localdate()))

    def post(self, request):
        scope, _ = branch_scope(request.user, request.data)
        check_inventory_write(request.user)
        action = request.data.get("action")
        if action == "lost":
            form = DemandInput(data=request.data)
            form.is_valid(raise_exception=True)
            LostSale.objects.create(**scope, created_by=request.user, **form.validated_data)
        elif action == "goals" and request.user.role == "superadmin":
            form = GoalInput(data=request.data)
            form.is_valid(raise_exception=True)
            MonthlyGoal.objects.update_or_create(
                **scope, month=timezone.localdate().replace(day=1),
                defaults=dict(form.validated_data, created_by=request.user),
            )
        else:
            raise PermissionDenied()
        return Response({"success": True})
