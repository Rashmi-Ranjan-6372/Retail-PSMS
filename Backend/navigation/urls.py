from django.urls import path

from .views import SidebarView

urlpatterns = [
    path("sidebar/", SidebarView.as_view(), name="sidebar"),
]
