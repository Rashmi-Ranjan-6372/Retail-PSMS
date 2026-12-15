from .recovery import GenerateCodes, VerifyRecovery, RecoverSMTP

from django.urls import path

from .views import (
    PlatformEmailConfigurationAPIView,
    RetailerEmailConfigurationAPIView,
    PlatformSMTPTestAPIView,
    PlatformSMTPSetupAPIView,
    RetailerSMTPTestAPIView
)


urlpatterns = [
    path("platform/codes/", GenerateCodes.as_view()),
    path("platform/recovery/verify/", VerifyRecovery.as_view()),
    path("platform/recovery/setup/", RecoverSMTP.as_view()),
    path("platform/",PlatformEmailConfigurationAPIView.as_view(),name="platform-email-configuration"),
    path("platform/setup/", PlatformSMTPSetupAPIView.as_view(), name="platform-smtp-setup"),
    path("platform/test/",PlatformSMTPTestAPIView.as_view(),name="platform-smtp-test"),
    path("retailer/",RetailerEmailConfigurationAPIView.as_view(),name="retailer-email-configuration"),
    path("retailer/test/",RetailerSMTPTestAPIView.as_view(),name="retailer-smtp-test"),
]
