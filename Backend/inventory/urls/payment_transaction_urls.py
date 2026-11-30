from django.urls import path

from inventory.views.payment_transaction_views import (
    PaymentTransactionListCreateView,
    PaymentTransactionDetailView,
    PaymentTransactionReverseView,
)

urlpatterns = []

urlpatterns += [
    path("payment-transactions/", PaymentTransactionListCreateView.as_view(), name="payment-transaction-list-create"),
    path("payment-transactions/<int:pk>/", PaymentTransactionDetailView.as_view(), name="payment-transaction-detail"),
    path("payment-transactions/<int:pk>/reverse/", PaymentTransactionReverseView.as_view(), name="payment-transaction-reverse"),
]