from django.db import transaction

from inventory.fsm import RETURN, next_state
from inventory.models import PurchaseReturn, PurchaseReturnItem, StockTransaction, StockTransactionItem
from inventory.services.purchase_return_item_service import process_purchase_return_item
from inventory.services.purchase_service import validate_purchase_supplier


@transaction.atomic
def post_supplier_return(user, batch, qty, data, credit=0):
    """Record one return using a batch locked by the caller."""
    scope = dict(retailer=user.retailer, branch=batch.branch, created_by=user)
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
    record.adjusted_amount = credit
    record.save(update_fields=["status", "adjusted_amount", "updated_at"])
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
    return record
