from inventory.views.sale_settlements_views import CollectReceiptView, PostSalesReturnView, ExchangeView
from django.urls import path

from inventory.views.sales_views import (
    SalesListCreateView,
    PrescriptionScanView,
    PrescriptionPhoneView,
    PrescriptionUploadView,
    SalesDetailView,
)

urlpatterns = [
    path("sales/prescription-scans/", PrescriptionPhoneView.as_view()),
    path("sales/prescription-scans/<uuid:scan_id>/", PrescriptionPhoneView.as_view()),
    path("sales/prescription-upload/", PrescriptionUploadView.as_view(), name="prescription-upload"),
    path("sales/prescription/", PrescriptionScanView.as_view(), name="prescription-scan"),
    path("sales/collect/", CollectReceiptView.as_view(), name="sales-collect"),
    path("sales/exchange/", ExchangeView.as_view(), name="sales-exchange"),
    path("sales/return/", PostSalesReturnView.as_view(), name="sales-return-post"),
    path("sales/", SalesListCreateView.as_view(), name="sales-list-create",),
    path("sales/<int:pk>/", SalesDetailView.as_view(), name="sales-detail",),
]