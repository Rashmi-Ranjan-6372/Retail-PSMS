from datetime import timedelta
from django.utils.timezone import localdate
from django.db.models.functions import TruncDate
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db.models import Prefetch, Sum, Count, Max, OuterRef, Subquery, F
from django.db.models.functions import Coalesce

from expenses.models import Expense
from inventory.models.sales_models import Sales
from inventory.models.sales_item_models import SalesItem
from inventory.models.sales_return_models import SalesReturn
from inventory.models.sales_return_item_models import SalesReturnItem

from inventory.models.stock_transaction_models import StockTransaction
from inventory.models.stock_transaction_item_models import StockTransactionItem
from inventory.models.stock_batch_models import StockBatch
from inventory.models.expiry_damage_models import ExpiryDamage, ExpiredStockAction
from inventory.models.stock_adjustment_models import StockAdjustment
from inventory.models.stock_transfer_models import StockTransfer

from inventory.models.payment_models import Payment
from inventory.models.receipt_models import Receipt
from inventory.models.purchase_return_models import PurchaseReturn

# =====================================================
# COMMON CONFIGURATION
# =====================================================

LOW_STOCK_THRESHOLD = 10


# =====================================================
# COMMON HELPER FUNCTIONS
# =====================================================


def apply_report_scope(queryset, retailer=None, branch=None, year=None):
    """
    Apply retailer and branch filters.

    Retailer is mandatory for all retailer-level reports.
    Branch filtering is optional for retailer-wide reports.

    Platform Owner global reports must use a separate
    explicitly authorized reporting path.
    """

    if retailer is None:
        raise ValidationError("Retailer scope is required for this report.")

    if branch is not None and branch.retailer_id != retailer.id:
        raise ValidationError("The selected branch does not belong to this retailer.")

    queryset = queryset.filter(
        retailer_id=retailer.id,
    )

    if branch is not None:
        queryset = queryset.filter(
            branch_id=branch.id,
        )

    if year:
        queryset = queryset.filter(created_at__date__range=(year.start_date, year.end_date))
    return queryset


def get_decimal_sum(queryset, field_name):
    """
    Calculate a decimal sum without forcing money precision
    onto quantity fields.

    The database field's original decimal precision is retained.
    """

    result = queryset.aggregate(
        total=Sum(field_name),
    )["total"]

    return result if result is not None else Decimal("0.00")


def validate_report_dates(from_date=None, to_date=None):
    """
    Validate report date range.
    """

    if from_date and to_date and from_date > to_date:
        raise ValidationError("From date cannot be greater than to date.")


# =====================================================
# ANALYTICS SERVICE
# =====================================================


class AnalyticsService:

    @staticmethod
    def get_analytics(retailer=None, branch=None, year=None):

        sales_queryset = apply_report_scope(
            Sales.objects.all(),
            retailer=retailer,
            branch=branch,
            year=year,
        )

        purchase_queryset = apply_report_scope(
            StockTransaction.objects.filter(
                transaction_type="PURCHASE",
            ),
            retailer=retailer,
            branch=branch,
            year=year,
        )

        total_sales = get_decimal_sum(
            sales_queryset,
            "net_amount",
        )

        total_purchase = get_decimal_sum(
            purchase_queryset,
            "total_amount",
        )

        total_customers = (
            sales_queryset.filter(customer__isnull=False)
            .values("customer_id")
            .distinct()
            .count()
        )

        total_suppliers = (
            purchase_queryset.filter(supplier__isnull=False)
            .values("supplier_id")
            .distinct()
            .count()
        )

        return {
            "total_sales": total_sales,
            "total_purchase": total_purchase,
            "total_profit": None,
            "total_customers": total_customers,
            "total_suppliers": total_suppliers,
        }


# =====================================================
# CUSTOMER LEDGER SERVICE
# =====================================================


def invoices_at_year_end(rows, year):
    if not year or year.end_date >= localdate():
        return rows

    # Reconstruct historical dues without changing the saved invoices.
    returns = SalesReturn.objects.filter(created_at__date__lte=year.end_date)
    rows = rows.prefetch_related(None).prefetch_related(Prefetch("sales_returns", queryset=returns))
    receipts = Receipt.objects.filter(
        reference_no__in=rows.values("invoice_no"), created_at__date__gt=year.end_date,
        retailer_id=year.retailer_id,
    ).values("branch_id", "customer_id", "reference_no").annotate(paid=Sum("paid_amount"))
    payments = {(r["branch_id"], r["customer_id"], r["reference_no"]): r["paid"] for r in receipts}
    for invoice in rows:
        paid = payments.get((invoice.branch_id, invoice.customer_id, invoice.invoice_no), 0)
        invoice.paid_amount -= paid
        invoice.due_amount += paid
    return list(rows)


class CustomerLedgerService:

    @staticmethod
    def get_customer_ledger(
        customer_id=None,
        retailer=None,
        branch=None,
        year=None,
    ):
        queryset = apply_report_scope(
            Sales.objects.prefetch_related("sales_returns").select_related(
                "customer",
                "branch",
            ),
            retailer=retailer,
            branch=branch,
            year=year,
        )

        # Walk-in invoices have no customer ledger.
        queryset = queryset.filter(customer__isnull=False, is_deleted=False)
        if customer_id is not None:
            queryset = queryset.filter(customer_id=customer_id)
        return invoices_at_year_end(queryset.order_by("-created_at", "-pk"), year)


# =====================================================
# DASHBOARD SERVICE
# =====================================================


class DashboardService:

    @staticmethod
    def stock_losses(retailer, branch, day=None, year=None):
        losses = apply_report_scope(ExpiryDamage.objects.all(), retailer, branch, year)
        returns = apply_report_scope(ExpiredStockAction.objects.filter(supplier_return__isnull=False),
                                     retailer, branch, year)
        if day:
            losses = losses.filter(created_at__date=day)
            returns = returns.filter(created_at__date=day)
        # Disposals already have a loss row. Supplier returns lose only the uncredited amount.
        return (get_decimal_sum(losses, "total_loss") + get_decimal_sum(returns, "cost")
                - get_decimal_sum(returns, "credit"))

    @staticmethod
    def operating_expenses(retailer, branch, day=None, year=None):
        rows = apply_report_scope(Expense.objects.filter(
            scope="retailer", status__in=["approved", "partially_paid", "paid"],
        ), retailer, branch)
        if year:
            rows = rows.filter(expense_date__range=(year.start_date, year.end_date))
        if day:
            rows = rows.filter(expense_date=day)
        amounts = rows.aggregate(base=Sum("amount"), tax=Sum("tax_amount"))
        return (amounts["base"] or Decimal("0")) + (amounts["tax"] or Decimal("0"))

    @staticmethod
    def gross_profit(completed, retailer, branch, today=None, year=None):
        period = {"created_at__date": today} if today else {}
        if year:
            period = {"created_at__date__range": (year.start_date, year.end_date)}
        invoices = completed.filter(**period)
        returns = apply_report_scope(SalesReturn.objects.filter(
            sales__in=completed, status="COMPLETED", **period,
        ), retailer, branch)
        movements = apply_report_scope(
            StockTransactionItem.objects.filter(transaction__status="POSTED"), retailer, branch,
        )
        sold = movements.filter(
            transaction__transaction_type="SALE", movement_type="OUT",
            transaction__reference_no__in=invoices.values("invoice_no"),
        )
        costs = {
            (ref, batch): (qty + free, price)
            for ref, batch, qty, free, price in sold.values_list(
                "transaction__reference_no", "batch_id", "qty", "free_qty", "purchase_price"
            )
        }
        profit = Decimal("0.00")
        penny = Decimal("0.01")
        for invoice in invoices.prefetch_related("items"):
            lines = list(invoice.items.all())
            if not lines:
                return None
            tax = sum(line.tax_amount for line in lines)
            if invoice.total_amount:
                tax = (tax * invoice.net_amount / invoice.total_amount).quantize(penny)
            profit += invoice.net_amount - tax
            for line in lines:
                cost = costs.get((invoice.invoice_no, line.batch_id))
                if not cost or cost[0] != line.qty + line.free_qty:
                    return None
                profit -= cost[0] * cost[1]

        # Returns reduce revenue on the return date. Only stock put back has recoverable cost.
        for record in returns.prefetch_related("items", "sales__items"):
            original = {line.batch_id: line for line in record.sales.items.all()}
            profit -= record.total_amount
            for item in record.items.all():
                line = original.get(item.batch_id)
                if line and line.amount:
                    profit += (item.amount * line.tax_amount / line.amount).quantize(penny)
        restocked = movements.filter(
            transaction__transaction_type="SALES_RETURN", movement_type="IN",
            transaction__reference_no__in=returns.values("return_no"),
        )
        for qty, free, price in restocked.values_list("qty", "free_qty", "purchase_price"):
            profit += (qty + free) * price
        return profit


    @staticmethod
    def frequent_customers(invoices, today):
        visits = invoices.filter(
            customer__isnull=False,
            created_at__date__range=(today - timedelta(days=29), today),
        ).values("customer_id", "customer__name").annotate(
            visit_days=Count(TruncDate("created_at"), distinct=True),
            last_visit=Max(TruncDate("created_at")),
        ).filter(visit_days__gte=2).order_by("-visit_days", "-last_visit", "customer_id")
        return list(visits[:5])

    @staticmethod
    def top_products(invoices):
        returned = SalesReturnItem.objects.filter(
            sales_return__sales__in=invoices, sales_return__status="COMPLETED",
            product_id=OuterRef("product_id"),
        ).order_by().values("product_id").annotate(units=Sum("qty")).values("units")
        ranked = SalesItem.objects.filter(sales__in=invoices).values(
            "product_id", "product__name",
        ).annotate(
            units=Sum("qty") - Coalesce(Subquery(returned), 0),
        ).filter(units__gt=0).order_by("-units", "product__name", "product_id")
        return list(ranked[:5])


    @staticmethod
    def admin_sections(retailer, branch=None):
        from backups.models import BackupLog

        customers = retailer.retailer_customers.filter(is_active=True)
        users = retailer.users.filter(is_active=True, is_deleted=False)
        years = retailer.financial_years.filter(is_active=True)
        if branch:
            customers = customers.filter(branch=branch)
            users = users.filter(branch=branch)
        year = years.filter(branch=branch).first()
        if branch and not year:
            year = years.filter(branch__isnull=True).first()

        return {
            "branch_name": branch.name if branch else None,
            "customers": customers.count(),
            "active_users": users.count(),
            "financial_year": year.name if year else None,
            "last_backup": retailer.backups.filter(
                status=BackupLog.Status.SUCCESS
            ).order_by("-created_at").values_list("created_at", flat=True).first(),
        }


    @staticmethod
    def get_dashboard(retailer=None, branch=None, *, include_profit=False):

        sales_queryset = apply_report_scope(
            Sales.objects.all(),
            retailer=retailer,
            branch=branch,
        )

        stock_queryset = apply_report_scope(
            StockBatch.objects.all(),
            retailer=retailer,
            branch=branch,
        )

        today = localdate()
        start = today - timedelta(days=6)
        completed = sales_queryset.filter(status="COMPLETED", is_deleted=False)
        weekly = completed.filter(created_at__date__range=(start, today))
        daily = {
            row["day"]: row for row in weekly
            .annotate(day=TruncDate("created_at")).values("day")
            .annotate(amount=Sum("net_amount"), invoices=Count("id")).order_by()
        }
        yesterday = today - timedelta(days=1)
        purchases = dict(
            apply_report_scope(StockTransaction.objects.all(), retailer, branch)
            .filter(transaction_type="PURCHASE", status="POSTED", created_at__date__range=(yesterday, today))
            .annotate(day=TruncDate("created_at")).values("day")
            .annotate(amount=Sum("total_amount")).order_by().values_list("day", "amount")
        )
        available = stock_queryset.filter(
            product__is_active=True, branch__is_active=True, available_qty__gt=0,
            is_expired=False, expiry_date__gte=today,
        )
        expiring = available.filter(expiry_date__lte=today + timedelta(days=90))

        def financials(day):
            if not include_profit:
                return None, None, None, None
            gross = DashboardService.gross_profit(completed, retailer, branch, day)
            expenses = DashboardService.operating_expenses(retailer, branch, day)
            losses = DashboardService.stock_losses(retailer, branch, day)
            net = gross - expenses - losses if gross is not None else None
            return gross, expenses, losses, net

        gross, expenses, losses, net = financials(today)
        previous_gross, previous_expenses, _, previous_net = financials(yesterday)
        return {
            "frequent_customers": DashboardService.frequent_customers(completed, today),
            "top_products": DashboardService.top_products(weekly),
            "billing": [
                daily.get(day, {"day": day, "amount": 0, "invoices": 0})
                for day in (start + timedelta(days=i) for i in range(7))
            ],
            "purchases_today": purchases.get(today, 0),
            "purchases_yesterday": purchases.get(yesterday, 0),
            "gross_profit_yesterday": previous_gross,
            "expenses_yesterday": previous_expenses,
            "net_profit_yesterday": previous_net,
            "gross_profit_today": gross,
            "expenses_today": expenses,
            "net_profit_today": net,
            "available_units": available.aggregate(units=Sum("available_qty"))["units"] or 0,
            "available_batches": available.count(),
            "recent_invoices": list(completed.order_by("-created_at", "-pk").values(
                "id", "invoice_no", "created_at", "branch__name", "net_amount",
            )[:10]),
            "expiring_count": expiring.filter(expiry_date__lte=today + timedelta(days=30)).count(),
            "expiring_60": expiring.filter(expiry_date__lte=today + timedelta(days=60)).count(),
            "expiring_90": expiring.count(),
            "stock_losses_today": losses,
            "expiring_batches": list(expiring.order_by("expiry_date", "pk").values(
                "id", "product__name", "branch__name", "batch_no", "expiry_date", "available_qty",
            )[:5]),
            "total_sales": get_decimal_sum(
                sales_queryset,
                "net_amount",
            ),
            "invoice_count": sales_queryset.aggregate(
                count=Count("id"),
            )["count"],
            "total_stock": get_decimal_sum(
                stock_queryset,
                "available_qty",
            ),
        }


# =====================================================
# EXPIRY REPORT SERVICE
# =====================================================


class ExpiryReportService:

    @staticmethod
    def get_report(retailer=None, branch=None):

        batches = apply_report_scope(
            StockBatch.objects.select_related("product", "branch", "supplier"),
            retailer=retailer,
            branch=branch,
        ).filter(expiry_date__lt=localdate(), available_qty__gt=0)

        # A disposal also creates an ExpiryDamage row. Count it only there.
        # Sum each source separately to avoid multiplying losses when both exist.
        expiry_losses = ExpiryDamage.objects.filter(
            batch_id=OuterRef("pk"), issue_type="EXPIRY",
        ).order_by().values("batch_id").annotate(total=Sum("total_loss"))

        return_losses = ExpiredStockAction.objects.filter(
            batch_id=OuterRef("pk"), supplier_return__isnull=False,
        ).order_by().values("batch_id").annotate(total=Sum(F("cost") - F("credit")))

        return batches.annotate(
            recorded_loss=(
                Coalesce(Subquery(expiry_losses.values("total")), Decimal("0.00"))
                + Coalesce(Subquery(return_losses.values("total")), Decimal("0.00"))
            ),
        ).order_by("expiry_date", "pk")


# =====================================================
# GST REPORT SERVICE
# =====================================================


class GSTReportService:

    @staticmethod
    def get_report(retailer=None, branch=None, year=None):

        queryset = apply_report_scope(
            SalesItem.objects.all(),
            retailer=retailer,
            branch=branch,
            year=year,
        )

        return {
            "total_tax": get_decimal_sum(
                queryset,
                "tax_amount",
            ),
        }


# =====================================================
# TAX REPORT SERVICE
# =====================================================


class TaxReportService(GSTReportService):
    """
    Reuses GST report calculation.
    """


# =====================================================
# LOW STOCK REPORT SERVICE
# =====================================================


class LowStockReportService:

    @staticmethod
    def get_report(
        retailer=None,
        branch=None,
        threshold=LOW_STOCK_THRESHOLD,
    ):

        if threshold < 0:
            raise ValidationError("Stock threshold cannot be negative.")

        queryset = apply_report_scope(
            StockBatch.objects.select_related(
                "product",
                "branch",
            ),
            retailer=retailer,
            branch=branch,
        )

        return queryset.filter(
            available_qty__gt=0,
            available_qty__lte=threshold,
        ).order_by(
            "available_qty",
        )


# =====================================================
# PAYMENT REPORT SERVICE
# =====================================================


class PaymentReportService:

    @staticmethod
    def get_report(retailer=None, branch=None, year=None):

        queryset = apply_report_scope(
            Payment.objects.all(),
            retailer=retailer,
            branch=branch,
            year=year,
        )

        summary = {
            "total_payment": get_decimal_sum(
                queryset,
                "paid_amount",
            ),
            "payment_count": queryset.count(),
        }

        return {
            "summary": summary,
            "data": queryset.order_by("-created_at"),
        }


# =====================================================
# PRODUCT LEDGER SERVICE
# =====================================================


class ProductLedgerService:

    @staticmethod
    def get_product_ledger(
        product_id=None,
        retailer=None,
        branch=None,
        year=None,
    ):
        queryset = apply_report_scope(
            StockTransactionItem.objects.select_related(
                "transaction",
                "product",
                "branch",
            ),
            retailer=retailer,
            branch=branch,
            year=year,
        )

        if product_id is not None:
            queryset = queryset.filter(product_id=product_id)
        return queryset.order_by("created_at", "pk")


# =====================================================
# PROFIT & LOSS SERVICE
# =====================================================


class ProfitLossService:

    @staticmethod
    def get_report(retailer=None, branch=None, *, year=None, include_profit=False):

        sales_queryset = apply_report_scope(
            Sales.objects.all(),
            retailer=retailer,
            branch=branch,
        )

        purchase_queryset = apply_report_scope(
            StockTransaction.objects.filter(
                transaction_type="PURCHASE",
            ),
            retailer=retailer,
            branch=branch,
            year=year,
        )

        gross = expenses = losses = None
        if include_profit:
            sales_queryset = sales_queryset.filter(status="COMPLETED", is_deleted=False)
            purchase_queryset = purchase_queryset.filter(status="POSTED")
            gross = DashboardService.gross_profit(sales_queryset, retailer, branch, year=year)
            expenses = DashboardService.operating_expenses(retailer, branch, year=year)
            losses = DashboardService.stock_losses(retailer, branch, year=year)

        if year:
            sales_queryset = sales_queryset.filter(created_at__date__range=(year.start_date, year.end_date))
        sales_total = get_decimal_sum(
            sales_queryset,
            "net_amount",
        )

        purchase_total = get_decimal_sum(
            purchase_queryset,
            "total_amount",
        )

        return {
            "overall": {
                "sales": sales_total,
                "purchase": purchase_total,
                "gross_profit": gross,
                "expenses": expenses,
                "stock_losses": losses,
                "profit": gross - expenses - losses if gross is not None else None,
            },
            "branch_wise": [],
            "message": "Profit uses recorded COGS, sales returns, approved expenses and recorded stock losses.",
        }


# =====================================================
# PURCHASE REPORT SERVICE
# =====================================================


class PurchaseReportService:

    @staticmethod
    def get_report(retailer=None, branch=None, year=None):

        queryset = apply_report_scope(
            StockTransaction.objects.filter(
                transaction_type="PURCHASE",
            ).select_related(
                "supplier",
                "branch",
            ),
            retailer=retailer,
            branch=branch,
            year=year,
        )

        summary = {
            "total_purchase": get_decimal_sum(
                queryset,
                "total_amount",
            ),
            "purchase_count": queryset.count(),
        }

        return {
            "summary": summary,
            "data": queryset.order_by("-created_at"),
        }


# =====================================================
# PURCHASE RETURN REPORT SERVICE
# =====================================================


class PurchaseReturnReportService:

    @staticmethod
    def get_report(retailer=None, branch=None, year=None):

        queryset = apply_report_scope(
            PurchaseReturn.objects.select_related(
                "supplier",
                "branch",
            ),
            retailer=retailer,
            branch=branch,
            year=year,
        )

        summary = {
            "total_returns": get_decimal_sum(
                queryset,
                "total_amount",
            ),
            "return_count": queryset.count(),
        }

        return {
            "summary": summary,
            "data": queryset.order_by("-created_at"),
        }


# =====================================================
# RECEIPT REPORT SERVICE
# =====================================================


class ReceiptReportService:

    @staticmethod
    def get_report(retailer=None, branch=None, year=None):

        queryset = apply_report_scope(
            Receipt.objects.all(),
            retailer=retailer,
            branch=branch,
            year=year,
        )

        summary = {
            "total_receipt": get_decimal_sum(
                queryset,
                "paid_amount",
            ),
            "receipt_count": queryset.count(),
        }

        return {
            "summary": summary,
            "data": queryset.order_by("-created_at"),
        }


# =====================================================
# SALES REPORT SERVICE
# =====================================================


class SalesReportService:

    @staticmethod
    def get_sales_report(
        filters=None,
        retailer=None,
        branch=None,
        year=None,
    ):

        queryset = apply_report_scope(
            Sales.objects.prefetch_related("sales_returns").select_related(
                "customer",
                "branch",
            ),
            retailer=retailer,
            branch=branch,
            year=year,
        )

        filters = filters or {}

        from_date = filters.get("from_date")
        to_date = filters.get("to_date")

        validate_report_dates(
            from_date=from_date,
            to_date=to_date,
        )

        if from_date:
            queryset = queryset.filter(
                created_at__date__gte=from_date,
            )

        if to_date:
            queryset = queryset.filter(
                created_at__date__lte=to_date,
            )

        if filters.get("customer"):
            queryset = queryset.filter(
                customer_id=filters["customer"],
            )

        # Use the same outstanding balance as checkout, including return credits.
        invoices = list(invoices_at_year_end(queryset.order_by("-created_at"), year))
        if filters.get("payment_status"):
            invoices = [sale for sale in invoices if sale.balance_status == filters["payment_status"]]
        return {
            "summary": {
                "total_sales": sum((sale.net_amount for sale in invoices), Decimal("0.00")),
                "total_paid": sum((sale.paid_amount for sale in invoices), Decimal("0.00")),
                "total_due": sum((sale.outstanding for sale in invoices), Decimal("0.00")),
                "invoice_count": len(invoices),
            },
            "data": invoices,
        }


# =====================================================
# SALES RETURN REPORT SERVICE
# =====================================================


class SalesReturnReportService:

    @staticmethod
    def get_report(retailer=None, branch=None, year=None):

        queryset = apply_report_scope(
            SalesReturn.objects.select_related(
                "sales",
                "branch",
            ),
            retailer=retailer,
            branch=branch,
            year=year,
        )

        summary = {
            "total_returns": get_decimal_sum(
                queryset,
                "total_amount",
            ),
            "refund_amount": get_decimal_sum(
                queryset,
                "refund_amount",
            ),
            "return_count": queryset.count(),
        }

        return {
            "summary": summary,
            "data": queryset.order_by("-created_at"),
        }


# =====================================================
# STOCK ADJUSTMENT REPORT SERVICE
# =====================================================


class StockAdjustmentReportService:

    @staticmethod
    def get_report(retailer=None, branch=None, year=None):

        queryset = apply_report_scope(
            StockAdjustment.objects.select_related("branch", "product", "batch"),
            retailer=retailer,
            branch=branch,
            year=year,
        )

        return queryset.order_by(
            "-created_at",
        )


# =====================================================
# STOCK REPORT SERVICE
# =====================================================


class StockReportService:

    @staticmethod
    def get_report(retailer=None, branch=None):

        queryset = apply_report_scope(
            StockBatch.objects.select_related(
                "product",
                "branch",
            ),
            retailer=retailer,
            branch=branch,
        )

        summary = {
            "total_stock": get_decimal_sum(
                queryset,
                "available_qty",
            ),
            "batch_count": queryset.count(),
        }

        return {
            "summary": summary,
            "data": queryset.order_by("-created_at"),
        }


# =====================================================
# STOCK TRANSFER REPORT SERVICE
# =====================================================


class StockTransferReportService:

    @staticmethod
    def get_report(retailer=None, branch=None, year=None):

        queryset = apply_report_scope(
            StockTransfer.objects.select_related("branch", "product", "batch", "from_branch", "to_branch"),
            retailer=retailer,
            branch=branch,
            year=year,
        )

        return queryset.order_by(
            "-created_at",
        )


# =====================================================
# SUPPLIER LEDGER SERVICE
# =====================================================


class SupplierLedgerService:

    @staticmethod
    def get_supplier_ledger(
        supplier_id=None,
        retailer=None,
        branch=None,
        year=None,
    ):
        queryset = apply_report_scope(
            StockTransaction.objects.select_related(
                "supplier",
                "branch",
            ),
            retailer=retailer,
            branch=branch,
            year=year,
        )

        queryset = queryset.filter(supplier__isnull=False)
        if supplier_id is not None:
            queryset = queryset.filter(supplier_id=supplier_id)
        return queryset.order_by("-created_at", "-pk")
