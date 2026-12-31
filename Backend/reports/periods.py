from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, Exists, OuterRef, Q, Sum

from django.utils.timezone import localdate

from branches.models import Branch
from masters.models import Supplier
from rest_framework.exceptions import ValidationError

from inventory.models import (
    Payment,
    PurchaseReturn,
    Receipt,
    Sales,
    SalesReturn,
    StockTransaction,
)
from inventory.models.payment_transaction_models import PaymentTransaction
from settings.models import FinancialYear
from settings.services.services import FinancialYearService


def available_years(retailer, branch):
    return (
        FinancialYear.objects.filter(retailer=retailer)
        .filter(Q(branch=branch) | Q(branch__isnull=True))
        .order_by("-start_date", "-branch_id")
    )


def resolve_year(request, retailer, branch):
    key = request.query_params.get("financial_year", "active")
    if key in ("active", "default"):
        active = FinancialYearService.get_active_financial_year(retailer, branch)
        if key == "default" and active:
            today = localdate()
            if active.start_date > today:
                current = available_years(retailer, branch).filter(
                    start_date__lte=today, end_date__gte=today
                )
                if branch:
                    branch_year = current.filter(branch=branch).first()
                    if branch_year:
                        return branch_year
                return current.filter(branch__isnull=True).first() or active
        return active
    if key == "all":
        return None
    if key.isdecimal() and len(key) <= 18:
        year = available_years(retailer, branch).filter(pk=int(key)).first()
        if year:
            return year
    raise ValidationError({"financial_year": "Choose a financial year in your scope."})


def total(rows, field):
    return rows.aggregate(value=Sum(field))["value"] or 0


def balances(scope, cutoff):
    # Start from current dues and undo settlements posted after the cutoff.
    invoices = Sales.objects.filter(
        **scope,
        status="COMPLETED",
        is_deleted=False,
        customer__isnull=False,
        created_at__date__lte=cutoff,
    )
    later_receipts = Receipt.objects.filter(
        **scope,
        created_at__date__gt=cutoff,
    ).filter(
        Exists(
            invoices.filter(
                invoice_no=OuterRef("reference_no"),
                customer_id=OuterRef("customer_id"),
                branch_id=OuterRef("branch_id"),
            )
        )
    )
    returns = SalesReturn.objects.filter(
        **scope, sales__in=invoices, status="COMPLETED", created_at__date__lte=cutoff
    )
    receivable = total(invoices, "due_amount") + total(later_receipts, "paid_amount")
    receivable -= total(returns, "total_amount") - total(returns, "refund_amount") - total(returns, "exchange_credit")

    bills = Payment.objects.filter(**scope, created_at__date__lte=cutoff)
    later = PaymentTransaction.objects.filter(
        payment__in=bills, transaction_date__date__gt=cutoff
    )
    credits = PurchaseReturn.objects.filter(
        **scope, status="COMPLETED", is_deleted=False, created_at__date__lte=cutoff
    )
    payable = total(bills, "due_amount") - total(credits, "adjusted_amount")
    payable += total(later.filter(transaction_type="PAYMENT"), "amount")
    payable -= total(later.filter(transaction_type="REVERSAL"), "amount")
    suppliers = Supplier.objects.filter(
        retailer=scope["retailer"], created_at__date__lte=cutoff
    )
    if "branch" in scope:
        # Shared suppliers have one retailer-wide opening amount, with no branch allocation.
        suppliers = suppliers.annotate(locations=Count("branches")).filter(
            locations=1, branches=scope["branch"]
        )
    payable += total(suppliers, "opening_balance")
    return {"receivable": receivable, "payable": payable}


def previous_year(scope, year):
    branch = scope.get("branch")
    prior = available_years(scope["retailer"], branch).filter(
        end_date=year.start_date - timedelta(days=1)
    )
    return prior.filter(branch=branch).first() or prior.filter(branch=None).first()


def balance_pair(scope, year):
    branch = scope.get("branch")
    key = str(branch.pk) if branch else "all"
    saved = year.closing_balances.get(key)
    if saved:
        return {
            point: {k: Decimal(v) for k, v in amounts.items()}
            for point, amounts in saved.items()
        }

    opening = balances(scope, year.start_date - timedelta(days=1))
    closing = balances(scope, year.end_date)
    previous = previous_year(scope, year)
    carried = previous and previous.closing_balances.get(key)
    if carried:
        for field, value in carried["closing"].items():
            closing[field] += Decimal(value) - opening[field]
            opening[field] = Decimal(value)
    return {"opening": opening, "closing": closing}


def freeze_balances(year):
    branches = [year.branch]
    if not year.branch_id:
        branches.extend(Branch.objects.filter(retailer=year.retailer))
    snapshots = {}
    for branch in branches:
        scope = {"retailer": year.retailer}
        if branch:
            scope["branch"] = branch
        snapshots[str(branch.pk) if branch else "all"] = {
            point: {key: str(value) for key, value in amounts.items()}
            for point, amounts in balance_pair(scope, year).items()
        }
    return snapshots


def turnover(scope, year):
    dates = (year.start_date, year.end_date)
    sales = Sales.objects.filter(
        **scope, status="COMPLETED", is_deleted=False, created_at__date__range=dates
    )
    purchases = StockTransaction.objects.filter(
        **scope,
        status="POSTED",
        transaction_type="PURCHASE",
        created_at__date__range=dates,
    )
    return {
        "sales": total(sales, "net_amount"),
        "purchases": total(purchases, "total_amount"),
    }


def year_summary(request, retailer, branch):
    years = available_years(retailer, branch)
    year = resolve_year(request, retailer, branch)
    data = {
        "years": list(
            years.values(
                "id", "name", "start_date", "end_date", "branch_id", "closed_at"
            )
        ),
        "selected": year.pk if year else None,
    }
    if year:
        scope = {"retailer": retailer}
        if branch:
            scope["branch"] = branch
        previous = previous_year(scope, year)
        data.update(balance_pair(scope, year))
        data["current"] = turnover(scope, year)
        data["previous"] = (
            {"name": previous.name, **turnover(scope, previous)} if previous else None
        )
    return data
