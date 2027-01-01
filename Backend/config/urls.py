from django.contrib import admin
from django.urls import path, include
from .availability import health

urlpatterns = [
    path("health/", health, name="health"),
    path('admin/', admin.site.urls),
    path('auth/', include('navigation.urls')),
    path('auth/', include('accounts.urls')),
    path('branches/', include('branches.urls')),
    path('masters/', include('masters.urls')),
    path('inventory/', include('inventory.urls')),
    path('racks/', include('racks.urls')),
    path('reports/', include('reports.urls')),
    path('settings/', include('settings.urls')),
    path('backups/', include('backups.urls')),
    path('subscriptions/', include('subscriptions.urls')),
    path('supports/', include('support.urls')),
    path('email-config/', include('email_config.urls')),
    path('notifications/', include('notifications.urls')),
    path('expenses/', include('expenses.urls')),
]
