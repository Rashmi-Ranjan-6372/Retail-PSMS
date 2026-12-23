from datetime import timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from config.pagination import paginate
from django.db.models import Count, F, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsRetailerOwner
from expenses.models import Expense
from inventory.models import Sales, SalesReturn, StockBatch
from settings.models import GeneralSetting
from .models import Branch
from .serializers import BranchSerializer


class BranchOverview(APIView):
    permission_classes = [IsRetailerOwner]

    def get(self, request, pk):
        shop = request.user.retailer
        branch = get_object_or_404(
            Branch, pk=pk, retailer=shop, deleted_at__isnull=True
        )
        scope = {"retailer": shop, "branch": branch}
        settings = (
            GeneralSetting.objects.filter(retailer=shop).first() or GeneralSetting()
        )
        try:
            today = timezone.localdate(timezone=ZoneInfo(settings.timezone))
        except (ZoneInfoNotFoundError, ValueError):
            today = timezone.localdate()

        batches = StockBatch.objects.filter(**scope, product__retailer=shop)
        users = User.objects.filter(
            **scope, is_deleted=False, is_superuser=False
        ).exclude(role="platform_owner")
        sales = Sales.objects.filter(**scope, status="COMPLETED", is_deleted=False)
        returns = SalesReturn.objects.filter(
            **scope, sales__in=sales, status="COMPLETED"
        )
        expenses = Expense.objects.filter(
            **scope, scope="retailer", status__in=["approved", "partially_paid", "paid"]
        )
        tables = {
            "stock": batches.filter(quantity__gt=0)
            .order_by("expiry_date", "pk")
            .values(
                "id",
                "batch_no",
                "quantity",
                "available_qty",
                "reserved_qty",
                "expiry_date",
                "purchase_price",
                "sale_price",
                product_name=F("product__name"),
            ),
            "users": users.order_by("username").values(
                "id", "username", "email", "phone", "role", "is_active"
            ),
            "sales": sales.order_by("-created_at", "-pk").values(
                "id",
                "invoice_no",
                "created_at",
                "net_amount",
                "paid_amount",
                "due_amount",
                "payment_status",
            ),
            "returns": returns.order_by("-created_at", "-pk").values(
                "id",
                "return_no",
                "created_at",
                "total_amount",
                "refund_amount",
                invoice_no=F("sales__invoice_no"),
            ),
            "expenses": expenses.order_by("-expense_date", "-pk").values(
                "id", "expense_number", "title", "expense_date", "status", "amount"
            ),
        }
        section = request.query_params.get("section", "stock")
        if section not in tables:
            raise ValidationError({"section": "Unknown branch section."})
        rows, pagination = paginate(request, tables[section], always=True)
        records = {"rows": list(rows), **pagination, "section": section}
        if request.query_params.get("records_only") == "true":
            return Response(records)

        usable = Q(expiry_date__gte=today)
        inventory = batches.aggregate(
            total=Sum("quantity", default=0),
            available=Sum("available_qty", filter=usable, default=0),
            reserved=Sum("reserved_qty", default=0),
            expired=Sum("quantity", filter=~usable, default=0),
            expiring=Sum(
                "quantity",
                filter=usable & Q(expiry_date__lte=today + timedelta(days=30)),
                default=0,
            ),
            products=Count("product", distinct=True, filter=Q(quantity__gt=0)),
            value=Sum(F("quantity") * F("purchase_price"), default=0),
        )
        inventory["low_stock"] = (
            batches.values("product_id")
            .annotate(units=Sum("available_qty", filter=usable, default=0))
            .filter(units__lte=settings.low_stock_limit)
            .count()
        )
        finance = sales.aggregate(
            invoices=Count("pk"),
            sales=Sum("net_amount", default=0),
            paid=Sum("paid_amount", default=0),
            due=Sum("due_amount", default=0),
        )
        finance["returns"] = returns.aggregate(amount=Sum("total_amount", default=0))[
            "amount"
        ]
        finance["revenue"] = finance["sales"] - finance["returns"]
        finance["expenses"] = expenses.aggregate(total=Sum("amount", default=0))[
            "total"
        ]
        return Response(
            {
                "branch": BranchSerializer(branch, context={"request": request}).data,
                "currency": settings.currency,
                "today": today,
                "threshold": settings.low_stock_limit,
                "inventory": inventory,
                "finance": finance,
                "records": records,
                "users": users.aggregate(
                    total=Count("pk"), active=Count("pk", filter=Q(is_active=True))
                ),
            }
        )
