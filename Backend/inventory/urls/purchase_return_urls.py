from inventory.views.purchases_views import (
    InvoiceScanView, InvoiceUploadView, PostPurchaseReturnView,
    PurchaseListCreateView, SupplierInvoiceView,
)
from django.urls import path

from inventory.views.purchase_return_views import (
    PurchaseReturnListCreateView,
    PurchaseReturnDetailView,
)

urlpatterns = [
    path("suppliers/<int:supplier_id>/invoices/", SupplierInvoiceView.as_view()),
    path("suppliers/<int:supplier_id>/invoices/<int:file_id>/", SupplierInvoiceView.as_view()),
    path("invoice-scans/", InvoiceScanView.as_view()),
    path("invoice-scans/<uuid:scan_id>/", InvoiceScanView.as_view()),
    path("invoice-upload/", InvoiceUploadView.as_view(), name="invoice-upload"),
    path("purchases/", PurchaseListCreateView.as_view(), name="purchase-list-create"),
    path("purchase-returns/post/", PostPurchaseReturnView.as_view(), name="post-purchase-return"),
    path("purchase-returns/", PurchaseReturnListCreateView.as_view(),name="purchase-return-list-create",),
    path("purchase-returns/<int:pk>/",PurchaseReturnDetailView.as_view(),name="purchase-return-detail",),
]