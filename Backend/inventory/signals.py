from django.db.models.signals import (
    post_save,
    post_delete,
)

from django.dispatch import receiver

from accounts.models import Retailer

# =====================================================
# SALES ITEM SIGNALS
# =====================================================

from inventory.models.sales_item_models import (
    SalesItem
)

from inventory.models.stock_batch_models import (
    StockBatch
)

from inventory.services.sales_service import (
    update_sales_totals
)


# =====================================================
# UPDATE SALES TOTAL AFTER SAVE
# =====================================================

@receiver(post_save, sender=SalesItem)
def update_sales_after_save(
    sender,
    instance,
    created,
    **kwargs
):

    if instance.sales.status == "DRAFT":
        update_sales_totals(instance.sales)


# =====================================================
# RESTORE STOCK AFTER SALES ITEM DELETE
# =====================================================

@receiver(post_delete, sender=SalesItem)
def restore_stock_after_sales_delete(
    sender,
    instance,
    **kwargs
):
    origin = kwargs.get("origin")
    if isinstance(origin, Retailer) and origin.pk == instance.retailer_id:
        return

    batch = instance.batch

    batch.available_qty += (
        instance.qty +
        instance.free_qty
    )

    batch.save()

    update_sales_totals(
        instance.sales
    )


# =====================================================
# PURCHASE RETURN ITEM SIGNALS
# =====================================================

from inventory.models.purchase_return_item_models import (
    PurchaseReturnItem
)

from inventory.services.purchase_return_service import (
    update_purchase_return_totals
)


# =====================================================
# UPDATE PURCHASE RETURN TOTAL
# =====================================================

@receiver(post_save, sender=PurchaseReturnItem)
def update_purchase_return_after_save(
    sender,
    instance,
    created,
    **kwargs
):

    update_purchase_return_totals(
        instance.purchase_return
    )


# =====================================================
# STOCK ADJUSTMENT SIGNALS
# =====================================================

from inventory.models.stock_adjustment_models import (
    StockAdjustment
)

from inventory.services.stock_adjustment_service import (
    process_stock_adjustment
)


# =====================================================
# PROCESS STOCK ADJUSTMENT
# =====================================================

@receiver(post_save, sender=StockAdjustment)
def process_adjustment_after_save(
    sender,
    instance,
    created,
    **kwargs
):

    if created and not kwargs.get("raw"):
        process_stock_adjustment(instance)
