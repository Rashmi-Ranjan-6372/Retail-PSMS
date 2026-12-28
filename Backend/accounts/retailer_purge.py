from collections import defaultdict

from django.db import transaction
from django.db.models import CASCADE
from django.db.models.deletion import Collector, ProtectedError

from accounts.models import LoginLog, UserSession
from expenses.models import (
    ExpenseApproval,
    ExpenseAttachment,
    ExpenseAuditLog,
    ExpensePayment,
    ExpenseReimbursement,
)
from inventory.models import PaymentTransaction
from masters.models import ProductVariant

# A protected reference alone does not establish ownership.
INDIRECT_OWNERS = {
    ExpenseApproval: "expense",
    ExpenseAttachment: "expense",
    ExpenseAuditLog: "expense",
    ExpensePayment: "expense",
    ExpenseReimbursement: "expense",
    PaymentTransaction: "payment",
    ProductVariant: "product",
}


class RetailerPurgeConflict(Exception):
    pass


class RetailerPurgeCollector(Collector):
    def can_fast_delete(self, objs, from_field=None):
        # Always inspect cascades before Django issues bulk deletes.
        return False

    def related_objects(self, related_model, related_fields, objs):
        records = super().related_objects(related_model, related_fields, objs)
        if hasattr(related_model, "retailer_id") and any(
            field.remote_field.on_delete is CASCADE for field in related_fields
        ):
            foreign_records = records.exclude(retailer_id=self.origin.pk)
            if related_model in (LoginLog, UserSession):
                # Older login/session rows can inherit the scope of their user.
                foreign_records = foreign_records.filter(retailer_id__isnull=False)
            if foreign_records.exists():
                raise RetailerPurgeConflict(
                    "Some linked records belong to another scope."
                )
        return records


def purge_retailer(retailer):
    """Resolve protected dependencies within the locked retailer transaction."""
    using = retailer._state.db
    retailer_id = retailer.pk

    def remove(records, ancestors):
        while True:
            collector = RetailerPurgeCollector(using=using, origin=retailer)
            try:
                collector.collect(records)
            except ProtectedError as error:
                blockers = defaultdict(set)
                for obj in error.protected_objects:
                    blockers[type(obj)].add(obj.pk)
                if not blockers:
                    raise
            else:
                collector.delete()
                return

            for model, ids in blockers.items():
                if model in ancestors:
                    raise RetailerPurgeConflict("Circular protected dependencies.")
                if hasattr(model, "retailer_id"):
                    scope = "retailer_id"
                elif model in INDIRECT_OWNERS:
                    scope = INDIRECT_OWNERS[model] + "__retailer_id"
                else:
                    raise RetailerPurgeConflict(
                        "Cannot establish linked record ownership."
                    )

                # A previous group may already have removed some of these rows.
                rows = model._base_manager.using(using).filter(pk__in=ids)
                if rows.exclude(**{scope: retailer_id}).exists():
                    raise RetailerPurgeConflict(
                        "Some linked records belong to another scope."
                    )
                rows = rows.filter(**{scope: retailer_id})
                if model is PaymentTransaction:
                    # Delete leaf reversals first, including chains of reversals.
                    while rows.exists():
                        leaves = rows.filter(reversal__isnull=True)
                        if not leaves.exists():
                            raise RetailerPurgeConflict("Unresolved payment reversals.")
                        remove(leaves, ancestors | {model})
                else:
                    remove(rows, ancestors | {model})

    with transaction.atomic(using=using):
        remove([retailer], {type(retailer)})
