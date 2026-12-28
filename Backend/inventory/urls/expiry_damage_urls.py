from inventory.views.expired_stock_views import ExpiredStockView
from django.urls import path

from inventory.views.expiry_damage_views import (
    ExpiryDamageListCreateView,
    ExpiryDamageDetailView,
)

urlpatterns = [
    path("expired-stock/", ExpiredStockView.as_view(), name="expired-stock"),
    path("expiry-damage/",ExpiryDamageListCreateView.as_view(),name="expiry-damage-list-create"),
    path("expiry-damage/<int:pk>/",ExpiryDamageDetailView.as_view(),name="expiry-damage-detail"),
]