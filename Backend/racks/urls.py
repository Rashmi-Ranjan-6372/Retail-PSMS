from django.urls import path

from . import views
from .scanner import PhoneScannerView

app_name = "racks"

urlpatterns = [
    path("scanner/", PhoneScannerView.as_view(), name="scanner"),
    path("bulk/", views.BulkLocations.as_view()),
    path("checks/", views.StockChecks.as_view()),
    path("settings/", views.RackSettingsListCreateAPIView.as_view(), name="settings-list-create"),
    path("settings/<int:pk>/", views.RackSettingsDetailAPIView.as_view(), name="settings-detail"),
    path("locations/", views.StorageLocationListCreateAPIView.as_view(), name="location-list-create"),
    path("locations/<int:pk>/", views.StorageLocationDetailAPIView.as_view(), name="location-detail"),
    path("preferences/", views.ProductLocationPreferenceListCreateAPIView.as_view(), name="preference-list-create"),
    path("preferences/<int:pk>/", views.ProductLocationPreferenceDetailAPIView.as_view(), name="preference-detail"),
    path("allocations/", views.BatchAllocationListCreateAPIView.as_view(), name="allocation-list-create"),
    path("allocations/<int:pk>/", views.BatchAllocationDetailAPIView.as_view(), name="allocation-detail"),
    path("movements/", views.RackMovementListCreateAPIView.as_view(), name="movement-list-create"),
    path("movements/<int:pk>/", views.RackMovementDetailAPIView.as_view(), name="movement-detail"),
]
