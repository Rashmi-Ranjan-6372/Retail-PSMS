from django.urls import path
from .branding import RetailerBrandingView
from .views import *
from .user_management import ActivityView, EditStaffView, EndSessionsView

urlpatterns = [
    path("users/<int:pk>/", EditStaffView.as_view()),
    path("users/<int:pk>/end-sessions/", EndSessionsView.as_view()),
    *[path(f"users/{section}/", ActivityView.as_view(), {"section": section}) for section in ActivityView.sections],
    path("retailer-branding/", RetailerBrandingView.as_view()),
    path("create-retailer/", CreateRetailerView.as_view()),
    path("validate-password-token/<uuid:token>/",ValidatePasswordTokenView.as_view()),
    path("set-password/",SetPasswordView.as_view()),
    path("assign/", AssignSubscriptionView.as_view()),
    path("retailers/list/", RetailerSubscriptionListView.as_view()),
    path("retailers/<int:retailer_id>/", UpdateRetailerView.as_view()),
    path("retailers/deactivate/<int:retailer_id>/", DeactivateRetailerView.as_view()),
    path("retailers/reactivate/<int:retailer_id>/", ReactivateRetailerView.as_view()),
    path("retailers/hard-delete/<int:retailer_id>/", HardDeleteRetailerView.as_view()),
    path("retailers/filter/", RetailerFilterView.as_view()),
    path('login/', LoginView.as_view()),
    path("verify-otp/", VerifyOTPView.as_view()),
    path("verify-password-setup-otp/",VerifyPasswordSetupOTPView.as_view(),),
    path("forgot-password/", ForgotPasswordView.as_view()),
    path('resend-otp/', ResendOTPView.as_view()),
    path('logout/', LogoutView.as_view()),
    path('logout-all/', LogoutAllDevicesView.as_view()),
    path('logout-all-except-own/', LogoutAllExceptOwnView.as_view()),
    path("logout-branch/", LogoutBranchView.as_view()),
    path('profile/', ProfileView.as_view()),
    path('create-staff/', CreateStaffView.as_view()),
    path('admin-reset-password/', AdminResetPasswordView.as_view()),
    path('token/refresh/', CustomTokenRefreshView.as_view()),
    path('user/deactivate/<int:user_id>/', DeactivateUserView.as_view()),
    path('user/reactivate/<int:user_id>/', ReactivateUserView.as_view()),
    path('user/delete/<int:user_id>/', DeleteUserView.as_view()),
    path('users/bulk-action/', BulkUserActionView.as_view()),
    path('users/filter/', UserFilterView.as_view()),
]
