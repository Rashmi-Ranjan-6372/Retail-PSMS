from settings.snapshots import SettingsBackups, RestoreSettings, SettingsBackupSchedule

from django.urls import path

from settings.views.setting_views import (
    FinancialYearView,
    CloseFinancialYearView,
    ApplyYearToAllBranchesView,
    GeneralSettingView,
    PlatformSettingView,
    PlatformSettingsActivityView,
)


urlpatterns = [
    path("financial-years/<int:pk>/apply-all/", ApplyYearToAllBranchesView.as_view()),
    path("financial-years/<int:pk>/close/", CloseFinancialYearView.as_view()),
    path("backups/", SettingsBackups.as_view()),
    path("backups/<int:pk>/restore/", RestoreSettings.as_view()),
    path("backups/schedule/", SettingsBackupSchedule.as_view()),
    path("platform/", PlatformSettingView.as_view(), name="platform-settings"),
    path("platform/activity/", PlatformSettingsActivityView.as_view(), name="platform-settings-activity"),
    path(
        "financial-years/",
        FinancialYearView.as_view(http_method_names=["get", "post", "head", "options"]),
        name="financial-year-list-create",
    ),
    path(
        "financial-years/<int:pk>/",
        FinancialYearView.as_view(http_method_names=["put", "delete", "options"]),
        name="financial-year-detail",
    ),
    path("general-settings/",GeneralSettingView.as_view(),name="general-settings"),
]
