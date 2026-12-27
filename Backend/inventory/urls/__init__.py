from inventory.views.insights import InsightsView
from inventory.views.operations import OperationsView
from django.urls import path
from inventory.views.access import InventoryAccessView

from . import (
    expiry_damage_urls,
    payment_transaction_urls,
    payment_urls,
    purchase_return_item_urls,
    purchase_return_urls,
    receipt_urls,
    sales_item_urls,
    sales_return_item_urls,
    sales_return_urls,
    sales_urls,
    stock_adjustment_urls,
    stock_batch_urls,
    stock_transaction_item_urls,
    stock_transaction_urls,
    stock_transfer_urls,
)

urlpatterns = [path("access/", InventoryAccessView.as_view(), name="inventory-access")]
urlpatterns.append(path("operations/", OperationsView.as_view()))
urlpatterns.append(path("insights/", InsightsView.as_view()))
for url_module in (
    expiry_damage_urls,
    payment_urls,
    purchase_return_urls,
    receipt_urls,
    sales_urls,
    sales_item_urls,
    sales_return_urls,
    stock_adjustment_urls,
    stock_batch_urls,
    stock_transaction_urls,
    stock_transfer_urls,
    sales_return_item_urls,
    purchase_return_item_urls,
    stock_transaction_item_urls,
    payment_transaction_urls,
):
    urlpatterns.extend(url_module.urlpatterns)
