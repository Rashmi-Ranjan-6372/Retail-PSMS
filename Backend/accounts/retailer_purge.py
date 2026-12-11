from django.db.models import CASCADE
from django.db.models.deletion import Collector

from accounts.models import LoginLog, UserSession
from expenses.models import (
    Expense,
    ExpenseApproval,
    ExpenseAttachment,
    ExpenseAuditLog,
    ExpenseBudget,
    ExpensePayment,
    ExpenseReimbursement,
    RecurringExpense,
)
from inventory.models import (
    ExpiryDamage,
    Payment,
    PaymentTransaction,
    Receipt,
    SalesItem,
    SalesReturn,
    SalesReturnItem,
    StockAdjustment,
    StockBatch,
    StockTransaction,
    StockTransactionItem,
    StockTransfer,
)
from masters.models import Product, ProductVariant
from subscriptions.models import PaymentHistory, RetailerSubscription
from support.models import SupportTicket


class RetailerPurgeConflict(Exception):
    pass


class RetailerPurgeCollector(Collector):
    def related_objects(self, related_model, related_fields, objs):
        records = super().related_objects(related_model, related_fields, objs)
        if (
            hasattr(related_model, "retailer_id")
            and any(field.remote_field.on_delete is CASCADE for field in related_fields)
        ):
            foreign_records = records.exclude(retailer_id=self.origin.pk)
            if related_model in (LoginLog, UserSession):
                # Older login/session rows can inherit the scope of their user.
                foreign_records = foreign_records.filter(retailer_id__isnull=False)
            if foreign_records.exists():
                raise RetailerPurgeConflict("Some linked records belong to another scope.")
        return records


def purge_retailer(retailer):
    """Remove tenant-owned dependencies inside the locked retailer transaction."""
    retailer_id = retailer.pk
    using = retailer._state.db

    def delete_records(records):
        collector = RetailerPurgeCollector(using=using, origin=retailer)
        collector.collect(records)
        collector.delete()

    # Delete payment reversals before their original transactions.
    transactions = PaymentTransaction.objects.using(using).filter(payment__retailer_id=retailer_id)
    delete_records(transactions.filter(reversal_of__isnull=False, reversal__isnull=True))
    delete_records(transactions)

    for model in (ExpenseAttachment, ExpenseApproval, ExpensePayment, ExpenseAuditLog, ExpenseReimbursement):
        delete_records(model.objects.using(using).filter(expense__retailer_id=retailer_id))

    delete_records(ProductVariant.objects.using(using).filter(product__retailer_id=retailer_id))

    # Children precede the records they protect. Shared catalogs are left to
    # the normal Django deletion rules after the tenant's dependents are gone.
    for model in (
        PaymentHistory, RetailerSubscription, SupportTicket,
        Expense, RecurringExpense, ExpenseBudget,
        SalesReturnItem, SalesReturn, Receipt, SalesItem, Payment,
        StockTransactionItem, StockAdjustment, StockTransfer, ExpiryDamage,
        StockTransaction, StockBatch, Product,
    ):
        delete_records(model.objects.using(using).filter(retailer_id=retailer_id))

    collector = RetailerPurgeCollector(using=using, origin=retailer)
    collector.collect([retailer])
    collector.delete()
