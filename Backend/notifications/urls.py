
from django.urls import path

from notifications.views import (
    NotificationListView, NotificationChangeView, NotificationPreferencesView,
    NotificationDetailView,
    UnreadNotificationCountView,
    MarkNotificationReadView,
    MarkAllNotificationsReadView,
    NotificationDeleteView,
    NotificationBulkDeleteView,
)


urlpatterns = [
    path("change/", NotificationChangeView.as_view(), name="notification-change"),
    path("preferences/", NotificationPreferencesView.as_view(), name="notification-preferences"),
    path("",NotificationListView.as_view(),name="notification-list",),
    path("bulk-delete/", NotificationBulkDeleteView.as_view(), name="notification-bulk-delete"),
    path("unread-count/",UnreadNotificationCountView.as_view(),name="unread-notification-count",),
    path("mark-all-read/",MarkAllNotificationsReadView.as_view(),name="mark-all-notifications-read",),
    path("<int:pk>/",NotificationDetailView.as_view(),name="notification-detail",),
    path("<int:pk>/read/",MarkNotificationReadView.as_view(),name="mark-notification-read",),
    path("<int:pk>/delete/",NotificationDeleteView.as_view(),name="notification-delete",),
]
