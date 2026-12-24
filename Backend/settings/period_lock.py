"""Guard financial postings, including changes that move a record out of a closed year."""

from django.db.models import Q
from django.db.models.signals import pre_delete, pre_save
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from settings.models import FinancialYear


def check_period(row):
    owner = row
    if row._meta.model_name == "cashday":
        day = row.date
    elif row._meta.model_name == "expense":
        day = row.expense_date
    elif row._meta.model_name == "expensepayment":
        owner = row.expense
        day = row.payment_date
    elif row._meta.model_name == "paymenttransaction":
        owner = row.payment
        day = timezone.localdate(row.transaction_date)
    else:
        day = timezone.localdate(row.created_at)
    if not owner.retailer_id:
        return
    branches = [owner.branch_id]
    if row._meta.model_name == "stocktransfer":
        branches.extend([row.from_branch_id, row.to_branch_id])
    locked = FinancialYear.objects.filter(
        Q(branch__isnull=True) | Q(branch_id__in=branches),
        retailer_id=owner.retailer_id,
        closed_at__isnull=False,
        start_date__lte=day,
        end_date__gte=day,
    ).exists()
    if locked:
        raise ValidationError(
            {"detail": "This transaction belongs to a closed financial year."}
        )


def guard_posting(sender, instance, raw=False, update_fields=None, **kwargs):
    if raw:
        return
    if (
        getattr(instance, "_settling", False)
        and update_fields
        and update_fields
        <= {"paid_amount", "due_amount", "payment_status", "status", "updated_at"}
    ):
        return
    check_period(instance)
    if instance.pk and not instance._state.adding:
        old = sender.objects.filter(pk=instance.pk).first()
        if old:
            check_period(old)


def guard_year(sender, instance, **kwargs):
    if (
        sender.objects.select_for_update()
        .filter(pk=instance.pk, closed_at__isnull=False)
        .exists()
    ):
        raise ValidationError({"detail": "Closed financial years cannot be deleted."})


pre_delete.connect(guard_year, sender=FinancialYear)
for model in (
    "inventory.CashDay",
    "inventory.StockCount",
    "inventory.PurchaseOrder",
    "inventory.Sales",
    "inventory.SalesItem",
    "inventory.SalesReturn",
    "inventory.SalesReturnItem",
    "inventory.PurchaseReturn",
    "inventory.PurchaseReturnItem",
    "inventory.StockTransaction",
    "inventory.StockTransactionItem",
    "inventory.StockAdjustment",
    "inventory.StockTransfer",
    "inventory.Payment",
    "inventory.PaymentTransaction",
    "inventory.Receipt",
    "inventory.ExpiryDamage",
    "inventory.ExpiredStockAction",
    "expenses.Expense",
    "expenses.ExpensePayment",
):
    pre_save.connect(guard_posting, sender=model)
    pre_delete.connect(guard_posting, sender=model)
