from inventory.views.sale_settlements import CollectReceiptView, PostSalesReturnView
from django.urls import path

from inventory.views.sales_views import (
    SalesListCreateView,
    SalesDetailView,
)

urlpatterns = [
    path("sales/collect/", CollectReceiptView.as_view(), name="sales-collect"),
    path("sales/return/", PostSalesReturnView.as_view(), name="sales-return-post"),
    path("sales/", SalesListCreateView.as_view(), name="sales-list-create",),
    path("sales/<int:pk>/", SalesDetailView.as_view(), name="sales-detail",),
]