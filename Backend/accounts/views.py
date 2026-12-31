import logging
import re
from base64 import b64encode
from io import BytesIO
import uuid

from config.pagination import paginate
from cryptography.fernet import InvalidToken
from django.core.exceptions import ImproperlyConfigured
from django.core.files.base import ContentFile
from PIL import Image, ImageOps
from rest_framework.exceptions import PermissionDenied, ValidationError
from collections.abc import Mapping

from accounts.fsm import change_user_state
from config import settings
from config.fsm import set_active
from branches.models import Branch
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated, AllowAny, BasePermission
from rest_framework.generics import ListAPIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.views import TokenRefreshView
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from django.contrib.auth import get_user_model
from django.contrib.auth.models import update_last_login
from django.shortcuts import get_object_or_404
from django.db.models import Count, F, OuterRef, Q
from django.db.models.functions import Coalesce
from django.db.models.deletion import ProtectedError, RestrictedError
from django.utils import timezone
from django.db import transaction
from django.contrib.auth import authenticate
from email_config.services.email_service import (
    send_platform_email,
    send_user_auth_email,
)
import random
from datetime import timedelta
from accounts.models import PasswordSetupToken
from .serializers import (
    UserListSerializer,
    STAFF_ROLES,
    AdminResetPasswordSerializer,
    LoginSerializer,
    RetailerSubscriptionListSerializer,
    UserSerializer,
    CreateStaffSerializer,
    RetailerCreateSerializer,
    RetailerUpdateSerializer,
    VerifyOTPSerializer,
    ResendOTPSerializer,
    AssignSubscriptionSerializer,
    RetailerSerializer,
    SetPasswordSerializer,
    ForgotPasswordSerializer,
)

from .permissions import IsAdmin, IsRetailerOwner, IsRetailerOwnerOrPlatformOwner
from .retailer_purge import RetailerPurgeConflict, purge_retailer
from .models import AuditLog, LoginLog, Retailer, UserSession, EmailOTP
from subscriptions.utils import (
    validate_user_subscription,
    check_subscription_write_access,
)
from subscriptions.models import SubscriptionPlan

User = get_user_model()

# =====================================================
# HELPER FUNCTIONS
# =====================================================


def get_client_ip(request):
    x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")

    if x_forwarded_for:
        return x_forwarded_for.split(",")[0].strip()

    return request.META.get("REMOTE_ADDR")


def get_user_agent(request):
    return request.META.get("HTTP_USER_AGENT", "")


def get_tokens_for_user(user):
    refresh = RefreshToken.for_user(user)

    refresh["user_id"] = user.id
    refresh["username"] = user.username
    refresh["role"] = user.role

    if user.retailer_id:
        refresh["retailer_id"] = user.retailer_id

    if user.branch_id:
        refresh["branch_id"] = user.branch_id

    return {
        "refresh": str(refresh),
        "access": str(refresh.access_token),
    }


def can_manage_user(request_user, target_user):

    if request_user.is_superuser:
        return True

    if (
        not request_user.retailer_id
        or target_user.is_superuser
        or target_user.is_deleted
        or target_user.role not in STAFF_ROLES
    ):
        return False

    if (
        getattr(request_user, "role", None) == "superadmin"
        and request_user.retailer_id == target_user.retailer_id
        and target_user.role != "superadmin"
    ):
        return True

    if (
        getattr(request_user, "role", None) == "admin"
        and request_user.retailer_id == target_user.retailer_id
        and request_user.branch_id == target_user.branch_id
        and target_user.role not in ["superadmin", "admin"]
    ):
        return True

    return False


def blacklist_user_sessions(user):

    sessions = UserSession.objects.filter(user=user, is_active=True)

    for session in sessions:
        try:
            RefreshToken(session.refresh_token).blacklist()
        except Exception:
            pass

    sessions.update(is_active=False, revoked_at=timezone.now())


def create_audit_log(
    user, action, model_name, object_id="", description="", request=None
):
    try:
        AuditLog.objects.create(
            user=user,
            action=action,
            model_name=model_name,
            object_id=str(object_id),
            description=description,
            ip_address=get_client_ip(request) if request else None,
            retailer=getattr(user, "retailer", None) if user else None,
            branch=getattr(user, "branch", None) if user else None,
        )
    except Exception:
        pass


# =====================================================
# Register a retailer and set up its first branch and owner account.
# =====================================================
class CreateRetailerView(APIView):

    permission_classes = [IsAuthenticated, IsRetailerOwnerOrPlatformOwner]

    def post(self, request):

        if not request.user.is_superuser:
            return Response(
                {
                    "success": False,
                    "message": "Only platform owner can create retailer",
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = RetailerCreateSerializer(
            data=request.data, context={"request": request}
        )

        if serializer.is_valid():

            with transaction.atomic():

                data = serializer.save()

                token_obj = PasswordSetupToken.objects.create(
                    user=data["user"],
                    expires_at=timezone.now() + timedelta(hours=24),
                    purpose="initial_setup",
                )

                setup_link = (
                    f"{settings.PASSWORD_SETUP_URL.rstrip('/')}/" f"{token_obj.token}"
                )

                current_plan = data["subscription"].plan

                available_plans = SubscriptionPlan.objects.filter(
                    is_active=True
                ).exclude(id=current_plan.id)

                upgrade_plans = ""

                for plan in available_plans:

                    upgrade_plans += (
                        f"\n{plan.name}\n"
                        f"Monthly Price : ₹{plan.monthly_price}\n"
                        f"Quarterly Price : ₹{plan.quarterly_price}\n"
                        f"Yearly Price : ₹{plan.yearly_price}\n"
                        f"Users Allowed : {plan.max_users}\n"
                        f"Branches Allowed : {plan.max_branches}\n"
                        f"Products Allowed : {plan.max_products}\n"
                    )

                send_platform_email(
                    subject="Welcome to Pharmacy ERP",
                    message=(
                        f"Hello {data['retailer'].owner_name},\n\n"
                        f"Your retailer account has been created successfully.\n\n"
                        f"Username : {data['user'].username}\n\n"
                        f"CURRENT SUBSCRIPTION DETAILS\n"
                        f"============================\n"
                        f"Plan Name : {current_plan.name}\n"
                        f"Plan Type : {current_plan.plan_type.title()}\n"
                        f"Monthly Price : ₹{current_plan.monthly_price}\n"
                        f"Quarterly Price : ₹{current_plan.quarterly_price}\n"
                        f"Yearly Price : ₹{current_plan.yearly_price}\n"
                        f"Max Users : {current_plan.max_users}\n"
                        f"Max Branches : {current_plan.max_branches}\n"
                        f"Max Products : {current_plan.max_products}\n\n"
                        f"SUBSCRIPTION INFORMATION\n"
                        f"========================\n"
                        f"Start Date : {data['subscription'].start_date}\n"
                        f"Expiry Date : {data['subscription'].expiry_date}\n"
                        f"Status : {data['subscription'].status}\n"
                        f"Billing Cycle : {data['subscription'].billing_cycle.title()}\n\n"
                        f"Set your password using the link below:\n\n"
                        f"{setup_link}\n\n"
                        f"This link will expire in 24 hours.\n"
                        "Choose and confirm a password of at least 8 characters. "
                        "If the link expires, use Forgot Password on the login page with this email address.\n"
                        "Then sign in with the username above and your new password. "
                        "We will send a verification code when you sign in.\n\n"
                        f"AVAILABLE UPGRADE PLANS\n"
                        f"=======================\n"
                        f"{upgrade_plans}\n"
                        f"For subscription upgrades, renewals, "
                        f"or technical support, please contact "
                        f"the Platform Support Team.\n\n"
                        f"Regards,\n"
                        f"Pharmacy ERP Team"
                    ),
                    recipient_list=[data["retailer"].email],
                )

            create_audit_log(
                user=request.user,
                action="create",
                model_name="Retailer",
                object_id=data["retailer"].id,
                description=(f"Created retailer " f"{data['retailer'].name}"),
                request=request,
            )

            create_audit_log(
                user=request.user,
                action="create",
                model_name="RetailerSubscription",
                object_id=data["subscription"].id,
                description=(
                    f"Assigned "
                    f"{data['subscription'].plan.name} "
                    f"plan to "
                    f"{data['retailer'].name}"
                ),
                request=request,
            )

            return Response(
                {
                    "success": True,
                    "message": (
                        "Retailer, Branch, Superadmin "
                        "and Subscription created successfully"
                    ),
                    "password_setup_sent": True,
                    "retailer": {
                        "id": data["retailer"].id,
                        "name": data["retailer"].name,
                        "email": data["retailer"].email,
                    },
                    "branch": {
                        "id": data["branch"].id,
                        "name": data["branch"].name,
                    },
                    "superadmin": {
                        "id": data["user"].id,
                        "username": data["user"].username,
                        "role": data["user"].role,
                    },
                    "subscription": {
                        "id": data["subscription"].id,
                        "plan": data["subscription"].plan.name,
                        "billing_cycle": data["subscription"].billing_cycle,
                        "start_date": data["subscription"].start_date,
                        "expiry_date": data["subscription"].expiry_date,
                        "status": data["subscription"].status,
                    },
                },
                status=status.HTTP_201_CREATED,
            )

        return Response(
            {"success": False, "errors": serializer.errors},
            status=status.HTTP_400_BAD_REQUEST,
        )


# =====================================================
# Assign a subscription plan to a retailer.
# =====================================================
class AssignSubscriptionView(APIView):

    permission_classes = [IsAuthenticated]

    def post(self, request):

        if not request.user.is_superuser:
            return Response(
                {
                    "success": False,
                    "message": "Only Platform Owner can assign subscriptions",
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = AssignSubscriptionSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {"success": False, "errors": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        subscription = serializer.save()

        create_audit_log(
            user=request.user,
            action="create",
            model_name="RetailerSubscription",
            object_id=subscription.id,
            description=(
                f"Assigned {subscription.plan.name} plan "
                f"to retailer {subscription.retailer.name}"
            ),
            request=request,
        )

        return Response(
            {
                "success": True,
                "message": "Subscription assigned successfully",
                "data": {
                    "retailer": subscription.retailer.name,
                    "plan": subscription.plan.name,
                    "start_date": subscription.start_date,
                    "expiry_date": subscription.expiry_date,
                    "status": subscription.status,
                },
            },
            status=status.HTTP_201_CREATED,
        )


# ====================================================================
# Verify the email code before allowing the user to set a password.
# ====================================================================
class VerifyPasswordSetupOTPView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "auth_password_setup"

    def post(self, request):
        token = request.data.get("token")
        otp = request.data.get("otp")

        if not token or not otp:
            return Response(
                {"success": False, "message": "Token and OTP are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            token_obj = PasswordSetupToken.objects.select_related("user").get(
                token=token
            )

        except (PasswordSetupToken.DoesNotExist, ValueError):
            return Response(
                {"success": False, "message": "Invalid password setup link."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not token_obj.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Password setup link expired or already used.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not token_obj.otp or not token_obj.otp_expires_at:
            return Response(
                {
                    "success": False,
                    "message": "OTP not found. Please request a new invitation.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if token_obj.otp_expires_at <= timezone.now():
            return Response(
                {
                    "success": False,
                    "message": "OTP has expired. Please request a new invitation.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if token_obj.otp != str(otp).strip():
            return Response(
                {"success": False, "message": "Invalid OTP."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        token_obj.is_otp_verified = True
        token_obj.save(update_fields=["is_otp_verified"])

        return Response(
            {
                "success": True,
                "message": "OTP verified successfully. You can now set your password.",
            },
            status=status.HTTP_200_OK,
        )


# ====================================================================
# Save the new password after verifying the setup or reset token.
# ====================================================================
class SetPasswordView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "auth_password_setup"

    def post(self, request):
        serializer = SetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        token = serializer.validated_data["token"]

        try:
            token_obj = PasswordSetupToken.objects.select_related("user").get(
                token=token
            )

        except (PasswordSetupToken.DoesNotExist, ValueError):
            return Response(
                {"success": False, "message": "Invalid token."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not token_obj.is_valid():
            return Response(
                {"success": False, "message": "Token expired or already used."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        initial_setup = token_obj.purpose == "initial_setup"
        if initial_setup and token_obj.user.has_usable_password():
            return Response(
                {"success": False, "message": "Password already set."}, status=400
            )

        if not initial_setup and not token_obj.is_otp_valid():
            return Response(
                {
                    "success": False,
                    "message": "Please verify your email OTP before setting your password.",
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        user = token_obj.user

        with transaction.atomic():
            claimed = PasswordSetupToken.objects.filter(
                pk=token_obj.pk, is_used=False, expires_at__gt=timezone.now()
            ).update(is_used=True, otp=None, otp_expires_at=None)
            if not claimed:
                return Response(
                    {"success": False, "message": "Token expired or already used."},
                    status=400,
                )
            user.set_password(serializer.validated_data["password"])
            user.save()

        create_audit_log(
            user=user,
            action="update",
            model_name="User",
            object_id=user.id,
            description=(
                "Initial password set via invitation"
                if initial_setup
                else "Password reset after OTP verification"
            ),
        )

        return Response(
            {"success": True, "message": "Password set successfully."},
            status=status.HTTP_200_OK,
        )


# ====================================================================
# Check whether the password link is valid and its email code has been verified.
# ====================================================================
class ValidatePasswordTokenView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, token):

        try:

            token_obj = PasswordSetupToken.objects.get(token=token)

        except PasswordSetupToken.DoesNotExist:

            return Response({"valid": False})

        return Response(
            {
                "valid": token_obj.is_valid(),
                "otp_verified": token_obj.is_otp_verified,
                "username": token_obj.user.username,
            }
        )


# ====================================================================
# Email a password reset link and verification code to the account holder.
# ====================================================================
class ForgotPasswordView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "auth_password_reset"

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        email = serializer.validated_data["email"]

        user = User.objects.filter(email=email).first()

        if not user:
            return Response(
                {
                    "success": False,
                    "message": "No account found with this email address.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        if not user.is_active:
            return Response(
                {
                    "success": False,
                    "message": "This account is inactive.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        PasswordSetupToken.objects.filter(
            user=user,
            is_used=False,
        ).update(
            is_used=True,
        )

        otp = str(random.randint(100000, 999999))

        password_token = PasswordSetupToken.objects.create(
            user=user,
            expires_at=timezone.now() + timedelta(hours=1),
            purpose="password_reset",
            otp=otp,
            otp_expires_at=timezone.now() + timedelta(minutes=10),
        )

        reset_link = (
            f"{settings.PASSWORD_RESET_URL.rstrip('/')}/"
            f"{user.id}/{password_token.token}"
        )

        email_message = (
            f"Hello {user.first_name or user.username},\n\n"
            "We received a request to reset your password.\n\n"
            f"Your password reset OTP is: {otp}\n\n"
            "This OTP is valid for 10 minutes.\n\n"
            "Click the link below to reset your password:\n\n"
            f"{reset_link}\n\n"
            "This link will expire in 1 hour.\n\n"
            "If you did not request a password reset, "
            "please ignore this email."
        )

        if user.is_superuser:
            send_platform_email(
                subject="Reset Your Password",
                message=email_message,
                recipient_list=[user.email],
            )
        else:
            send_user_auth_email(
                user=user,
                subject="Reset Your Password",
                message=email_message,
                recipient_list=[user.email],
            )

        return Response(
            {
                "success": True,
                "message": (
                    "Password reset link and OTP have been sent "
                    "to your registered email."
                ),
            },
            status=status.HTTP_200_OK,
        )


# ====================================================================
# List retailers with their subscription details.
# ====================================================================
class RetailerSubscriptionListView(ListAPIView):

    permission_classes = [IsAuthenticated]
    serializer_class = RetailerSubscriptionListSerializer

    def get_queryset(self):

        if not self.request.user.is_superuser:
            return Retailer.objects.none()

        # ====================================================================
        # COUNT USERS AND BRANCHES WITHOUT EXTRA QUERIES PER ROW
        # ====================================================================
        # Separate counts avoid multiplying users by branches in a join.
        users = User.objects.filter(retailer_id=OuterRef("pk"), is_deleted=False)
        branches = Branch.objects.filter(
            retailer_id=OuterRef("pk"), deleted_at__isnull=True
        )

        def count_per_retailer(rows):
            totals = rows.order_by().values("retailer_id").annotate(total=Count("pk"))
            return Coalesce(totals.values("total"), 0)

        return (
            Retailer.objects.select_related("subscription__plan")
            .annotate(
                current_users=count_per_retailer(users),
                current_branches=count_per_retailer(branches),
            )
            .order_by("-created_at")
        )

    def list(self, request, *args, **kwargs):

        queryset = self.get_queryset()

        queryset, pagination = paginate(request, queryset, include_count=True)
        data = self.get_serializer(queryset, many=True).data
        return Response({"success": True, **pagination, "data": data})


# ====================================================================
# Update the selected retailer’s account details.
# ====================================================================
class UpdateRetailerView(APIView):

    permission_classes = [IsAuthenticated]

    def patch(self, request, retailer_id):

        if not request.user.is_superuser:
            return Response({"error": "Permission denied"}, status=403)

        try:
            retailer = Retailer.objects.get(id=retailer_id, is_deleted=False)

        except Retailer.DoesNotExist:
            return Response({"error": "Retailer not found"}, status=404)

        serializer = RetailerUpdateSerializer(retailer, data=request.data, partial=True)

        if serializer.is_valid():

            serializer.save()

            create_audit_log(
                user=request.user,
                action="update",
                model_name="Retailer",
                object_id=retailer.id,
                description=f"Updated retailer {retailer.name}",
                request=request,
            )

            return Response(
                {
                    "success": True,
                    "message": "Retailer updated successfully",
                    "data": serializer.data,
                }
            )

        return Response(serializer.errors, status=400)


# ====================================================================
# Permanently remove a retailer and its associated records.
# ====================================================================
class HardDeleteRetailerView(APIView):

    permission_classes = [IsAuthenticated]

    def delete(self, request, retailer_id):

        if not request.user.is_superuser:
            return Response({"error": "Permission denied"}, status=403)

        try:
            with transaction.atomic():
                retailer = Retailer.objects.select_for_update().get(id=retailer_id)

                if retailer.is_active:
                    return Response(
                        {
                            "error": "Deactivate this retailer before permanently deleting it."
                        },
                        status=status.HTTP_409_CONFLICT,
                    )

                confirmation_name = (
                    request.data.get("confirmation_name")
                    if isinstance(request.data, Mapping)
                    else None
                )
                if (
                    not isinstance(confirmation_name, str)
                    or confirmation_name.strip() != retailer.name.strip()
                ):
                    return Response(
                        {
                            "error": "Enter the retailer name exactly as shown to confirm deletion."
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                retailer_name = retailer.name
                if request.data.get("purge_linked_records") is True:
                    if retailer.users.filter(
                        Q(is_superuser=True) | Q(role="platform_owner")
                    ).exists():
                        raise RetailerPurgeConflict(
                            "A Platform Owner account is linked to this retailer."
                        )
                    purge_retailer(retailer)
                else:
                    retailer.delete()

        except Retailer.DoesNotExist:
            return Response({"error": "Retailer not found"}, status=404)
        except RetailerPurgeConflict as error:
            return Response(
                {"error": f"{error} The retailer remains deactivated."},
                status=status.HTTP_409_CONFLICT,
            )
        except (ProtectedError, RestrictedError) as error:
            records = (
                error.protected_objects
                if isinstance(error, ProtectedError)
                else error.restricted_objects
            )
            record_types = sorted(
                {str(record._meta.verbose_name_plural) for record in records}
            )
            details = (
                f" Linked records include {', '.join(record_types)}."
                if record_types
                else ""
            )
            return Response(
                {
                    "error": f"This retailer has protected records and remains deactivated.{details}"
                },
                status=status.HTTP_409_CONFLICT,
            )

        create_audit_log(
            user=request.user,
            action="delete",
            model_name="Retailer",
            object_id=retailer_id,
            description=f"Hard deleted retailer {retailer_name}",
            request=request,
        )

        return Response({"success": True, "message": "Retailer permanently deleted"})


# ====================================================================
# Restore access for a deactivated retailer.
# ====================================================================
class ReactivateRetailerView(APIView):

    permission_classes = [IsAuthenticated]

    def patch(self, request, retailer_id):

        if not request.user.is_superuser:
            return Response({"error": "Permission denied"}, status=403)

        try:
            retailer = Retailer.objects.get(id=retailer_id, is_deleted=False)

        except Retailer.DoesNotExist:
            return Response({"error": "Retailer not found"}, status=404)

        updated = Retailer.objects.filter(pk=retailer.pk, is_deleted=False).update(
            is_active=True, updated_at=timezone.now()
        )
        if not updated:
            return Response({"error": "Retailer not found"}, status=404)

        create_audit_log(
            user=request.user,
            action="update",
            model_name="Retailer",
            object_id=retailer.id,
            description=f"Reactivated retailer {retailer.name}",
            request=request,
        )

        return Response(
            {"success": True, "message": "Retailer reactivated successfully"}
        )


# ====================================================================
# Disable retailer access while keeping the account records.
# ====================================================================
class DeactivateRetailerView(APIView):

    permission_classes = [IsAuthenticated]

    def patch(self, request, retailer_id):

        if not request.user.is_superuser:
            return Response({"error": "Permission denied"}, status=403)

        try:
            retailer = Retailer.objects.get(id=retailer_id, is_deleted=False)

        except Retailer.DoesNotExist:
            return Response({"error": "Retailer not found"}, status=404)

        with transaction.atomic():
            updated = Retailer.objects.filter(pk=retailer.pk, is_deleted=False).update(
                is_active=False, updated_at=timezone.now()
            )
            if not updated:
                return Response({"error": "Retailer not found"}, status=404)
            User.objects.filter(retailer=retailer).update(is_active=False)

        create_audit_log(
            user=request.user,
            action="update",
            model_name="Retailer",
            object_id=retailer.id,
            description=f"Deactivated retailer {retailer.name}",
            request=request,
        )

        return Response(
            {"success": True, "message": "Retailer deactivated successfully"}
        )


# ====================================================================
# Find retailers that match the requested filters.
# ====================================================================
class RetailerFilterView(ListAPIView):

    permission_classes = [IsAuthenticated]
    serializer_class = RetailerSerializer

    def get_queryset(self):

        if not self.request.user.is_superuser:
            return Retailer.objects.none()

        queryset = Retailer.objects.select_related("subscription", "subscription__plan")

        search = self.request.query_params.get("search")
        is_active = self.request.query_params.get("is_active")
        plan_id = self.request.query_params.get("plan_id")
        subscription_status = self.request.query_params.get("subscription_status")

        # ================= SEARCH =================

        if search:

            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(owner_name__icontains=search)
                | Q(email__icontains=search)
                | Q(mobile__icontains=search)
            )

        # ================= ACTIVE FILTER =================

        if is_active is not None:

            queryset = queryset.filter(is_active=is_active.lower() == "true")

        # ================= PLAN FILTER =================

        if plan_id:

            queryset = queryset.filter(subscription__plan_id=plan_id)

        # ================= STATUS FILTER =================

        if subscription_status:

            queryset = queryset.filter(subscription__status=subscription_status)

        return queryset.order_by("-created_at")

    def list(self, request, *args, **kwargs):

        queryset = self.get_queryset()

        queryset, pagination = paginate(request, queryset, include_count=True)
        data = self.get_serializer(queryset, many=True).data
        return Response({"success": True, **pagination, "data": data})


# =====================================================
# LOGIN
# =====================================================


def deliver_login_otp(record, message):
    try:
        if send_user_auth_email(
            user=record.user,
            subject="Retail PSMS Login OTP",
            message=message,
            recipient_list=[record.user.email],
        ):
            return None
    except (InvalidToken, ImproperlyConfigured, ValueError, OSError) as exc:
        logging.getLogger(__name__).error(
            "Login OTP delivery failed (%s)", type(exc).__name__
        )

    record.delete()
    return Response(
        {
            "success": False,
            "message": "Unable to send the login code. Please contact your administrator to check email settings.",
        },
        status=status.HTTP_503_SERVICE_UNAVAILABLE,
    )


# =====================================================
# Check login credentials and start email verification when required.
# =====================================================
class LoginView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "auth_login"

    MAX_ACTIVE_DEVICES = 3

    def post(self, request):

        serializer = LoginSerializer(data=request.data)

        ip = get_client_ip(request)
        user_agent = get_user_agent(request)

        if not serializer.is_valid():

            account = getattr(serializer, "login_account", None)
            LoginLog.objects.create(
                user=account,
                retailer=getattr(account, "retailer", None),
                branch=getattr(account, "branch", None),
                ip_address=ip,
                user_agent=user_agent,
                status="failed",
            )

            create_audit_log(
                user=None,
                action="login",
                model_name="UserSession",
                object_id="failed",
                description="Failed login attempt",
                request=request,
            )

            return Response(
                {"success": False, "errors": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = serializer.validated_data

        # =====================================================
        # ACCOUNT LOCKOUT CHECK
        # =====================================================

        if user.is_account_locked():

            return Response(
                {
                    "success": False,
                    "message": f"Account locked until {user.account_locked_until}",
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        # =====================================================
        # ACCOUNT STATUS CHECK
        # =====================================================

        if not user.is_active:

            return Response(
                {"success": False, "message": "Account is inactive"},
                status=status.HTTP_403_FORBIDDEN,
            )

        if getattr(user, "is_deleted", False):

            return Response(
                {"success": False, "message": "Account has been deleted"},
                status=status.HTTP_403_FORBIDDEN,
            )

        if user.requires_login_otp:
            otp = str(random.randint(100000, 999999))

            EmailOTP.objects.filter(user=user).delete()

            record = EmailOTP.objects.create(
                user=user, otp=otp, expires_at=timezone.now() + timedelta(minutes=5)
            )

            failure = deliver_login_otp(
                record, f"Your OTP is {otp}. Valid for 5 minutes."
            )
            if failure is not None:
                # Only the password-verified login flow may offer SMTP recovery.
                if user.is_platform_owner and user.retailer_id is None:
                    failure.data["smtp_recovery_available"] = True
                    failure["Cache-Control"] = "no-store"
                return failure

            create_audit_log(
                user=user,
                action="login",
                model_name="EmailOTP",
                object_id=user.id,
                description="OTP sent for login verification",
                request=request,
            )

            return Response(
                {
                    "success": True,
                    "otp_required": True,
                    "user_id": user.id,
                    "message": "OTP has been sent to your registered email.",
                },
                status=status.HTTP_200_OK,
            )

        # =====================================================
        # NORMAL LOGIN FOR OTHER ROLES
        # =====================================================

        device_id = request.data.get("device_id", "unknown")

        active_sessions = UserSession.objects.filter(
            user=user, is_active=True
        ).order_by("created_at")

        if active_sessions.count() >= self.MAX_ACTIVE_DEVICES:

            oldest_session = active_sessions.first()

            try:
                RefreshToken(oldest_session.refresh_token).blacklist()
            except Exception:
                pass

            set_active(oldest_session, False)
            oldest_session.revoked_at = timezone.now()

            oldest_session.save(update_fields=["is_active", "revoked_at"])

        # Generate JWT tokens
        tokens = get_tokens_for_user(user)

        # Create user session
        session = UserSession.objects.create(
            user=user,
            retailer_id=user.retailer_id,
            branch_id=user.branch_id,
            device_id=device_id,
            refresh_token=tokens["refresh"],
            ip_address=ip,
            user_agent=user_agent,
            is_active=True,
        )

        # Create login log
        LoginLog.objects.create(
            user=user,
            retailer=user.retailer,
            branch=user.branch,
            ip_address=ip,
            user_agent=user_agent,
            status="success",
        )

        # Create audit log
        create_audit_log(
            user=user,
            action="login",
            model_name="UserSession",
            object_id=session.id,
            description=f"User logged in from device {device_id}",
            request=request,
        )

        # Update last login
        update_last_login(None, user)

        return Response(
            {"success": True, "user": UserSerializer(user).data, "tokens": tokens},
            status=status.HTTP_200_OK,
        )


# =====================================================
# Verify the login code and issue authentication tokens.
# =====================================================
class VerifyOTPView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "auth_otp"
    MAX_ACTIVE_DEVICES = 3

    def post(self, request):

        serializer = VerifyOTPSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {"success": False, "errors": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = serializer.validated_data["user"]
        entered_otp = serializer.validated_data["otp"].strip()

        otp_obj = (
            EmailOTP.objects.filter(user=user, is_verified=False)
            .order_by("-created_at")
            .first()
        )

        if not otp_obj:
            return Response(
                {
                    "success": False,
                    "message": "No OTP found. Please request a new OTP.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if otp_obj.expires_at < timezone.now():
            otp_obj.delete()
            return Response(
                {"success": False, "message": "OTP expired"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if otp_obj.otp.strip() != entered_otp:
            return Response(
                {"success": False, "message": "Invalid OTP"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        otp_obj.is_verified = True
        otp_obj.save(update_fields=["is_verified"])


        ip = get_client_ip(request)
        user_agent = get_user_agent(request)

        device_id = request.data.get("device_id", "unknown")

        active_sessions = UserSession.objects.filter(
            user=user, is_active=True
        ).order_by("created_at")

        if active_sessions.count() >= self.MAX_ACTIVE_DEVICES:

            oldest_session = active_sessions.first()

            try:
                RefreshToken(oldest_session.refresh_token).blacklist()
            except Exception:
                pass

            set_active(oldest_session, False)
            oldest_session.revoked_at = timezone.now()

            oldest_session.save(update_fields=["is_active", "revoked_at"])

        refresh = RefreshToken.for_user(user)

        session = UserSession.objects.create(
            user=user,
            retailer=user.retailer,
            branch=user.branch,
            device_id=device_id,
            refresh_token=str(refresh),
            ip_address=ip,
            user_agent=user_agent,
            is_active=True,
        )

        LoginLog.objects.create(
            user=user,
            retailer=user.retailer,
            branch=user.branch,
            ip_address=ip,
            user_agent=user_agent,
            status="success",
        )

        create_audit_log(
            user=user,
            action="login",
            model_name="UserSession",
            object_id=session.id,
            description=f"OTP verified and login completed from {device_id}",
            request=request,
        )

        otp_obj.delete()

        return Response(
            {
                "success": True,
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


# =====================================================
# Send a replacement login code to the user’s email address.
# =====================================================
class ResendOTPView(APIView):

    permission_classes = [AllowAny]
    throttle_scope = "auth_otp"

    def post(self, request):

        serializer = ResendOTPSerializer(data=request.data)

        if not serializer.is_valid():

            return Response(
                {"success": False, "errors": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = serializer.validated_data["user"]

        EmailOTP.objects.filter(user=user).delete()

        otp = str(random.randint(100000, 999999))

        record = EmailOTP.objects.create(
            user=user, otp=otp, expires_at=timezone.now() + timedelta(minutes=5)
        )

        otp_message = (
            f"Dear {user.username},\n\n"
            f"Your login OTP is: {otp}\n\n"
            f"This OTP is valid for 5 minutes."
        )

        failure = deliver_login_otp(record, otp_message)
        if failure is not None:
            return failure

        create_audit_log(
            user=user,
            action="login",
            model_name="EmailOTP",
            object_id=user.id,
            description="OTP resent successfully",
            request=request,
        )

        return Response(
            {"success": True, "message": "OTP resent successfully"},
            status=status.HTTP_200_OK,
        )


# =====================================================
# Check the refresh token and session before renewing access.
# =====================================================
class CustomTokenRefreshView(TokenRefreshView):

    serializer_class = TokenRefreshSerializer
    permission_classes = [AllowAny]

    def post(self, request, *args, **kwargs):

        old_refresh = request.data.get("refresh")

        try:
            response = super().post(request, *args, **kwargs)

        except TokenError:
            return Response(
                {"success": False, "error": "Invalid or expired token"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        new_refresh = response.data.get("refresh")

        if old_refresh and new_refresh:

            session = UserSession.objects.filter(
                refresh_token=old_refresh, is_active=True
            ).first()

            if session:
                session.refresh_token = new_refresh
                session.save(update_fields=["refresh_token"])

        return response


# =====================================================
# Return the signed-in user’s profile.
# =====================================================
class ProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):

        return Response({"success": True, "data": UserSerializer(request.user).data})


# =====================================================
# Create a staff account with the selected role and branch.
# =====================================================
class CreateStaffView(APIView):

    permission_classes = [IsAuthenticated, IsAdmin]

    @transaction.atomic
    def post(self, request):

        serializer = CreateStaffSerializer(
            data=request.data, context={"request": request}
        )

        if not serializer.is_valid():

            return Response(
                {"success": False, "errors": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # ==========================================
        # PLATFORM OWNER
        # ==========================================
        if request.user.is_superuser:

            retailer_id = request.data.get("retailer")
            branch_id = serializer.validated_data.get("branch")

            if not retailer_id or not branch_id:
                return Response(
                    {"success": False, "message": "Retailer and branch are required"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            try:
                retailer = Retailer.objects.get(id=retailer_id)

            except Retailer.DoesNotExist:
                return Response(
                    {"success": False, "message": "Retailer not found"},
                    status=status.HTTP_404_NOT_FOUND,
                )

            check_subscription_write_access(retailer)
            validate_user_subscription(retailer)

            branch = Branch.objects.filter(
                id=branch_id, retailer_id=retailer_id
            ).first()

            if not branch:
                return Response(
                    {"success": False, "message": "Branch does not belong to retailer"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            user = serializer.save(retailer=retailer, branch=branch)

        # ==========================================
        # RETAILER OWNER (SUPERADMIN)
        # ==========================================
        elif request.user.role == "superadmin":

            retailer = Retailer.objects.select_for_update().get(
                pk=request.user.retailer_id
            )
            validate_user_subscription(retailer)

            branch_id = serializer.validated_data.get("branch")

            if not branch_id:
                return Response(
                    {"success": False, "message": "Branch is required"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            branch = Branch.objects.filter(
                id=branch_id, retailer=retailer, is_active=True, deleted_at__isnull=True
            ).first()

            if not branch:
                return Response(
                    {"success": False, "message": "Invalid branch"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            user = serializer.save(retailer=request.user.retailer, branch=branch)

        # ==========================================
        # ADMIN
        # ==========================================
        else:

            check_subscription_write_access(request.user.retailer)

            validate_user_subscription(request.user.retailer)

            user = serializer.save(
                retailer=request.user.retailer, branch=request.user.branch
            )

        create_audit_log(
            user=request.user,
            action="create",
            model_name="User",
            object_id=user.id,
            description=f"Created user {user.username}",
            request=request,
        )

        return Response(
            {
                "success": True,
                "message": "Staff created successfully",
                "data": UserSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


# =====================================================
# End the session identified by the supplied refresh token.
# =====================================================
class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):

        refresh_token = request.data.get("refresh")

        if not refresh_token:
            return Response(
                {"error": "Refresh token required"}, status=status.HTTP_400_BAD_REQUEST
            )

        session = UserSession.objects.filter(
            user=request.user, refresh_token=refresh_token, is_active=True
        ).first()

        if not session:
            return Response(
                {"error": "Invalid session"}, status=status.HTTP_400_BAD_REQUEST
            )

        try:
            RefreshToken(refresh_token).blacklist()

        except TokenError:
            return Response(
                {"error": "Token invalid or expired"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        set_active(session, False)
        session.revoked_at = timezone.now()
        session.save(update_fields=["is_active", "revoked_at"])

        log = LoginLog.objects.filter(
            user=request.user, logout_time__isnull=True
        ).last()

        if log:
            log.logout_time = timezone.now()
            log.save(update_fields=["logout_time"])

        create_audit_log(
            user=request.user,
            action="logout",
            model_name="UserSession",
            object_id=session.id,
            description="User logged out from device",
            request=request,
        )

        return Response({"success": True, "message": "Logged out successfully"})


# =====================================================
# End all active sessions within the caller’s permitted scope.
# =====================================================
class LogoutAllDevicesView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):

        user = request.user

        # ================= PLATFORM OWNER =================
        if user.is_superuser:

            retailer_id = request.data.get("retailer_id")

            if not retailer_id:
                return Response(
                    {"error": "retailer_id required for platform logout"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            sessions = UserSession.objects.filter(
                user__retailer_id=retailer_id, is_active=True
            )

        # ================= RETAILER SUPERADMIN =================
        elif user.role == "superadmin":

            sessions = UserSession.objects.filter(
                user__retailer_id=user.retailer_id, is_active=True
            )

        # ================= ADMIN =================
        elif user.role == "admin":

            sessions = UserSession.objects.filter(
                user__retailer_id=user.retailer_id,
                user__branch_id=user.branch_id,
                is_active=True,
            )

        # ================= NORMAL USER =================
        else:

            sessions = UserSession.objects.filter(user=user, is_active=True)

        count = sessions.count()

        for session in sessions:
            try:
                RefreshToken(session.refresh_token).blacklist()
            except Exception:
                pass

        sessions.update(is_active=False)

        create_audit_log(
            user=request.user,
            action="logout",
            model_name="UserSession",
            object_id="all_devices",
            description=f"Logged out {count} devices",
            request=request,
        )

        return Response(
            {"success": True, "message": f"Logged out from {count} device(s)."},
            status=status.HTTP_200_OK,
        )


# =====================================================
# End permitted sessions while keeping the current device signed in.
# =====================================================
class LogoutAllExceptOwnView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):

        current_refresh = request.data.get("refresh")
        retailer_id = request.data.get("retailer_id")

        if not current_refresh:
            return Response({"error": "Refresh token required"}, status=400)

        user = request.user

        if user.is_superuser:

            if not retailer_id:
                return Response(
                    {"error": "retailer_id required for superuser"}, status=400
                )

            sessions = UserSession.objects.filter(
                user__retailer_id=retailer_id, is_active=True
            )

        elif user.role == "superadmin":
            sessions = UserSession.objects.filter(
                user__retailer_id=user.retailer_id, is_active=True
            )

        elif user.role == "admin":
            sessions = UserSession.objects.filter(
                user__retailer_id=user.retailer_id,
                user__branch_id=user.branch_id,
                is_active=True,
            )

        else:
            sessions = UserSession.objects.filter(user=user, is_active=True)

        sessions = sessions.exclude(refresh_token=current_refresh)

        count = sessions.count()

        for session in sessions:
            try:
                RefreshToken(session.refresh_token).blacklist()
            except Exception:
                pass

        sessions.update(is_active=False)

        create_audit_log(
            user=request.user,
            action="logout",
            model_name="UserSession",
            object_id="except_current",
            description=f"Logged out {count} other sessions",
            request=request,
        )

        return Response(
            {"success": True, "message": f"Logged out from {count} other device(s)."},
            status=200,
        )


# =====================================================
# Sign users out of the selected branch.
# =====================================================
class LogoutBranchView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):

        branch_id = request.data.get("branch_id")

        if not branch_id:
            return Response(
                {"error": "Branch ID is required"}, status=status.HTTP_400_BAD_REQUEST
            )

        try:
            branch = Branch.objects.get(id=branch_id)

        except Branch.DoesNotExist:
            return Response(
                {"error": "Branch not found"}, status=status.HTTP_404_NOT_FOUND
            )

        user = request.user

        if user.is_superuser:
            pass

        elif user.role == "superadmin":

            if user.retailer != branch.retailer:
                return Response(
                    {"error": "You can only logout users from your own retailer"},
                    status=status.HTTP_403_FORBIDDEN,
                )

        elif user.role == "admin":

            if user.branch_id != branch.id or user.retailer != branch.retailer:
                return Response(
                    {
                        "error": "You can only logout users from your own retailer and branch"
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

        else:
            return Response(
                {"error": "Permission denied"}, status=status.HTTP_403_FORBIDDEN
            )

        sessions = UserSession.objects.filter(
            user__retailer=branch.retailer, user__branch=branch, is_active=True
        )

        logged_out_count = 0

        for session in sessions:
            try:
                RefreshToken(session.refresh_token).blacklist()
                logged_out_count += 1
            except Exception:

                pass

        sessions.update(is_active=False)

        create_audit_log(
            user=request.user,
            action="logout",
            model_name="UserSession",
            object_id=f"branch_{branch.id}",
            description=f"Logged out branch {branch.name}",
            request=request,
        )

        return Response(
            {
                "success": True,
                "message": f"Logged out {logged_out_count} user(s) from {branch.name}.",
                "branch": branch.name,
            },
            status=status.HTTP_200_OK,
        )


# =====================================================
# Reset the password for a user the administrator can manage.
# =====================================================
class AdminResetPasswordView(APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    def post(self, request):

        if not request.user.is_superuser:
            check_subscription_write_access(request.user.retailer)

        serializer = AdminResetPasswordSerializer(
            data=request.data, context={"request": request}
        )

        if serializer.is_valid():

            serializer.save()

            create_audit_log(
                user=request.user,
                action="update",
                model_name="User",
                object_id="password_reset",
                description="Admin reset user password",
                request=request,
            )

            return Response({"success": True, "message": "Password reset successfully"})

        return Response(
            {"success": False, "errors": serializer.errors},
            status=status.HTTP_400_BAD_REQUEST,
        )


# =====================================================
# Disable sign-in for the selected user.
# =====================================================
class DeactivateUserView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, user_id):

        if not request.user.is_superuser:
            check_subscription_write_access(request.user.retailer)

        try:
            target_user = User.objects.get(id=user_id)

        except User.DoesNotExist:
            return Response({"error": "User not found"}, status=404)

        if not can_manage_user(request.user, target_user):
            return Response({"error": "Permission denied"}, status=403)

        if request.user == target_user:
            return Response({"error": "You cannot deactivate yourself"}, status=400)

        change_user_state(target_user, "deactivate")
        blacklist_user_sessions(target_user)
        target_user.save(update_fields=["is_active"])

        create_audit_log(
            user=request.user,
            action="update",
            model_name="User",
            object_id=target_user.id,
            description=f"Deactivated user {target_user.username}",
            request=request,
        )

        return Response({"success": True, "message": "User deactivated successfully"})


# =====================================================
# Allow a previously deactivated user to sign in again.
# =====================================================
class ReactivateUserView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, user_id):

        if not request.user.is_superuser:
            check_subscription_write_access(request.user.retailer)

        try:
            target_user = User.objects.get(id=user_id)

        except User.DoesNotExist:
            return Response({"error": "User not found"}, status=404)

        if not can_manage_user(request.user, target_user):
            return Response({"error": "Permission denied"}, status=403)

        change_user_state(target_user, "reactivate")
        target_user.save(update_fields=["is_active"])

        create_audit_log(
            user=request.user,
            action="update",
            model_name="User",
            object_id=target_user.id,
            description=f"Reactivated user {target_user.username}",
            request=request,
        )

        return Response({"success": True, "message": "User reactivated successfully"})


# =====================================================
# Mark the user as deleted and disable the account.
# =====================================================
class DeleteUserView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, user_id):

        if not (request.user.is_superuser or request.user.role == "superadmin"):
            return Response({"error": "Only superadmin can delete users"}, status=403)

        if not request.user.is_superuser:
            check_subscription_write_access(request.user.retailer)

        try:
            target_user = User.objects.get(id=user_id)

        except User.DoesNotExist:
            return Response({"error": "User not found"}, status=404)

        if request.user == target_user:
            return Response({"error": "You cannot delete yourself"}, status=400)

        change_user_state(target_user, "delete")
        blacklist_user_sessions(target_user)
        username = target_user.username

        target_user.save(update_fields=["is_deleted", "is_active"])

        create_audit_log(
            user=request.user,
            action="delete",
            model_name="User",
            object_id=user_id,
            description=f"Deleted user {username}",
            request=request,
        )

        return Response({"success": True, "message": "User deleted permanently"})


# =====================================================
# Apply the requested account action to multiple users.
# =====================================================
class BulkUserActionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):

        if not request.user.is_superuser:
            check_subscription_write_access(request.user.retailer)

        action = request.data.get("action")
        user_ids = request.data.get("user_ids", [])

        if not user_ids:
            return Response({"error": "No users selected"}, status=400)

        users = User.objects.filter(id__in=user_ids, is_deleted=False).exclude(
            id=request.user.id
        )

        if request.user.is_superuser:
            pass

        elif request.user.role == "superadmin":
            users = users.filter(retailer=request.user.retailer)

        else:
            users = users.filter(
                retailer=request.user.retailer, branch=request.user.branch
            )

        if not users.exists():
            return Response({"error": "No valid users found"}, status=400)

        affected_ids = []

        with transaction.atomic():

            if action == "deactivate":

                for user in users.select_for_update().filter(is_active=True):
                    change_user_state(user, "deactivate")
                    blacklist_user_sessions(user)
                    user.save(update_fields=["is_active"])

                    affected_ids.append(user.id)

                audit_action = "update"
                audit_desc = f"Bulk deactivated users: {affected_ids}"

            elif action == "reactivate":

                for user in users.select_for_update().filter(is_active=False):
                    change_user_state(user, "reactivate")
                    user.save(update_fields=["is_active"])
                    affected_ids.append(user.id)
                updated = len(affected_ids)

                audit_action = "update"
                audit_desc = f"Bulk reactivated {updated} users: " f"{affected_ids}"

            elif action == "delete":

                if not (request.user.is_superuser or request.user.role == "superadmin"):
                    return Response(
                        {"error": "Only superadmin can delete users"}, status=403
                    )

                for user in users.select_for_update():

                    affected_ids.append({"id": user.id, "username": user.username})

                    blacklist_user_sessions(user)

                    change_user_state(user, "delete")
                    user.save(update_fields=["is_deleted", "is_active"])

                audit_action = "delete"
                audit_desc = f"Bulk deleted users: {affected_ids}"

            else:
                return Response({"error": "Invalid action"}, status=400)

            create_audit_log(
                user=request.user,
                action=audit_action,
                model_name="User",
                object_id="bulk",
                description=audit_desc,
                request=request,
            )

        return Response(
            {
                "success": True,
                "message": (f"{action.capitalize()} " "completed successfully"),
                "affected_count": len(affected_ids),
            }
        )


# =====================================================
# List users matching the filters within the caller’s access permissions.
# =====================================================
class UserFilterView(ListAPIView):
    permission_classes = [IsAuthenticated, IsAdmin]
    serializer_class = UserListSerializer

    def get_queryset(self):
        user = self.request.user

        if user.is_superuser:
            queryset = User.objects.select_related("retailer", "branch")

        elif user.role == "superadmin":
            queryset = (
                User.objects.select_related("branch")
                .filter(retailer=user.retailer, is_deleted=False, is_superuser=False)
                .exclude(role="platform_owner")
            )

        else:
            queryset = User.objects.filter(retailer=user.retailer, branch=user.branch)

        role = self.request.query_params.get("role")
        is_active = self.request.query_params.get("is_active")
        retailer_id = self.request.query_params.get("retailer_id")
        branch_id = self.request.query_params.get("branch_id")
        search = self.request.query_params.get("search")

        if role:
            queryset = queryset.filter(role=role)

        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() == "true")

        if retailer_id and user.is_superuser:
            queryset = queryset.filter(retailer_id=retailer_id)

        if branch_id:
            queryset = queryset.filter(branch_id=branch_id)

        if search:
            queryset = queryset.filter(
                Q(username__icontains=search)
                | Q(email__icontains=search)
                | Q(phone__icontains=search)
            )

        return queryset.order_by("-id")

    def list(self, request, *args, **kwargs):
        queryset = self.get_queryset()
        queryset, pagination = paginate(request, queryset, include_count=True)
        serializer = self.get_serializer(queryset, many=True)

        return Response({"success": True, **pagination, "data": serializer.data})


# =====================================================
# STAFF ACCESS AND SESSION MANAGEMENT
# =====================================================


class StaffUpdateSerializer(serializers.ModelSerializer):
    role = serializers.ChoiceField(choices=STAFF_ROLES)

    class Meta:
        model = User
        fields = ("phone", "role", "branch")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["branch"].allow_null = False
        self.fields["branch"].queryset = Branch.objects.filter(
            retailer=self.instance.retailer,
            is_active=True,
            deleted_at__isnull=True,
        )


def get_staff_for_update(owner, pk):
    """Lock a staff record belonging to this owner for the current transaction."""
    return get_object_or_404(
        User.objects.select_for_update(),
        pk=pk,
        retailer=owner.retailer,
        is_deleted=False,
        is_superuser=False,
        role__in=STAFF_ROLES,
    )


# =====================================================
# Update staff details and end existing sessions if the role or branch changes.
# =====================================================
class EditStaffView(APIView):
    permission_classes = [IsRetailerOwner]

    @transaction.atomic
    def patch(self, request, pk):
        check_subscription_write_access(request.user.retailer)
        user = get_staff_for_update(request.user, pk)
        previous_access = (user.role, user.branch_id)
        serializer = StaffUpdateSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()

        # Existing sessions must not retain the old role or branch.
        if previous_access != (user.role, user.branch_id):
            blacklist_user_sessions(user)
        create_audit_log(
            request.user, "update", "User", pk, f"Updated {user.username}", request
        )
        return Response({"success": True})


# =====================================================
# Let the retailer owner sign a staff member out of all devices.
# =====================================================
class EndSessionsView(APIView):
    permission_classes = [IsRetailerOwner]

    @transaction.atomic
    def post(self, request, pk):
        user = get_staff_for_update(request.user, pk)
        blacklist_user_sessions(user)
        create_audit_log(
            request.user,
            "logout",
            "User",
            pk,
            f"Ended all sessions for {user.username}",
            request,
        )
        return Response({"success": True})


# =====================================================
# USER SESSIONS, LOGIN HISTORY AND AUDIT LOGS
# =====================================================


def paginated_activity_response(request, rows, **extra):
    rows, pagination = paginate(request, rows, always=True)
    return Response({"data": list(rows), **pagination, **extra})


class CanReadBranchAudit(BasePermission):

    def has_permission(self, request, view):
        user = request.user
        return (
            user.is_authenticated
            and user.is_admin_user
            and not user.is_deleted
            and not user.is_superuser
            and user.retailer_id is not None
            and user.branch_id is not None
            and Branch.objects.filter(
                pk=user.branch_id,
                retailer_id=user.retailer_id,
                is_active=True,
                deleted_at__isnull=True,
            ).exists()
        )


# =====================================================
# Show account activity within the user’s permitted branches.
# =====================================================
class ActivityView(APIView):
    def get_permissions(self):
        if self.kwargs.get("section") == "audit-logs":
            return [(IsRetailerOwner | CanReadBranchAudit)()]
        return [IsRetailerOwner()]

    sections = {
        "sessions": {
            "model": UserSession,
            "timestamp": "created_at",
            "fields": ("last_activity", "is_active", "revoked_at", "user_agent"),
            "status_field": "is_active",
            "summary_values": (True, False),
        },
        "login-logs": {
            "model": LoginLog,
            "timestamp": "login_time",
            "fields": ("status", "logout_time", "user_agent"),
            "status_field": "status",
            "summary_values": ("success", "failed"),
        },
        "audit-logs": {
            "model": AuditLog,
            "timestamp": "timestamp",
            "fields": ("action", "model_name", "object_id", "description"),
            "status_field": "action",
            "summary_values": ("create", "update"),
        },
    }

    def get(self, request, section):
        config = self.sections[section]
        model = config["model"]
        timestamp = config["timestamp"]
        status_field = config["status_field"]

        rows = model.objects.filter(
            retailer=request.user.retailer,
            user__retailer=request.user.retailer,
            user__is_superuser=False,
        )
        if model is AuditLog and request.user.is_admin_user:
            rows = rows.filter(branch_id=request.user.branch_id)

        first, second = config["summary_values"]
        stats = rows.aggregate(
            total=Count("pk"),
            users=Count("user", distinct=True),
            first=Count("pk", filter=Q(**{status_field: first})),
            second=Count("pk", filter=Q(**{status_field: second})),
        )

        search = request.query_params.get("search", "").strip()
        if search:
            condition = Q(user__username__icontains=search) | Q(
                branch__name__icontains=search
            )
            if model is AuditLog:
                condition |= Q(description__icontains=search) | Q(
                    model_name__icontains=search
                )
            rows = rows.filter(condition)
        value = request.query_params.get("status")
        if value:
            if model is UserSession:
                value = value == "true"
            rows = rows.filter(**{status_field: value})
        rows = rows.order_by("-" + timestamp, "-pk").values(
            "id",
            "user_id",
            "ip_address",
            timestamp,
            *config["fields"],
            username=F("user__username"),
            role=F("user__role"),
            branch_name=F("branch__name"),
        )
        return paginated_activity_response(request, rows, stats=stats)


# =====================================================
# List temporarily locked accounts across the owner’s branches.
# =====================================================
class LockedAccountsView(APIView):
    permission_classes = [IsRetailerOwner]

    def get(self, request):
        rows = User.objects.filter(
            retailer=request.user.retailer,
            is_deleted=False,
            is_superuser=False,
            account_locked_until__gt=timezone.now(),
        ).filter(Q(branch__isnull=True) | Q(branch__retailer=request.user.retailer))
        search = request.query_params.get("search", "").strip()
        if search:
            rows = rows.filter(
                Q(username__icontains=search) | Q(branch__name__icontains=search)
            )
        rows = rows.order_by("account_locked_until", "pk").values(
            "id",
            "username",
            "role",
            "failed_login_attempts",
            "account_locked_until",
            branch_name=F("branch__name"),
        )
        return paginated_activity_response(request, rows)


# =====================================================
# Clear a staff member’s login lock and record the action.
# =====================================================
class UnlockAccountView(APIView):
    permission_classes = [IsRetailerOwner]

    @transaction.atomic
    def post(self, request, pk):
        user = get_staff_for_update(request.user, pk)
        if user.branch_id and user.branch.retailer_id != request.user.retailer_id:
            return Response({"detail": "Account not found."}, status=404)
        if not user.is_account_locked():
            return Response({"detail": "This account is no longer locked."}, status=409)
        user.failed_login_attempts = 0
        user.account_locked_until = None
        user.save(update_fields=["failed_login_attempts", "account_locked_until"])
        AuditLog.objects.create(
            user=request.user,
            retailer=request.user.retailer,
            branch=user.branch,
            action="update",
            model_name="User",
            object_id=str(pk),
            description=f"Unlocked account for {user.username}",
            ip_address=get_client_ip(request),
        )
        return Response({"success": True})


# Retailer branding
def thumbnail(file):
    with Image.open(file, formats=("JPEG", "PNG", "WEBP")) as image:
        if image.width * image.height > 16000000:
            raise ValueError("Image too large")
        image.thumbnail((192, 192))
        output = BytesIO()
        logo = ImageOps.exif_transpose(image).convert("RGBA")
        logo.info.clear()
        logo.save(output, format="PNG")
        return output.getvalue()


def logo_data_url(logo):
    if not logo:
        return None
    try:
        with logo.open("rb") as file:
            return "data:image/png;base64," + b64encode(thumbnail(file)).decode()
    except (OSError, ValueError, Image.DecompressionBombError):
        return None


class RetailerBrandingView(APIView):
    permission_classes = [IsAuthenticated]

    def retailer(self, user, *, editing=False):
        if (
            user.is_superuser
            or user.is_platform_owner
            or not user.retailer_id
            or user.is_deleted
            or not user.is_active
            or (editing and user.role != "superadmin")
        ):
            raise PermissionDenied()
        return user.retailer

    def get(self, request):
        retailer = self.retailer(request.user)
        logo = logo_data_url(retailer.logo)
        from settings.models import GeneralSetting

        data = {"name": retailer.name, "logo": logo}
        zone = (
            GeneralSetting.objects.filter(retailer=retailer)
            .values_list("timezone", flat=True)
            .first()
        )
        if zone:
            data["timezone"] = zone
        if request.user.branch_id:
            data["branch_name"] = (
                retailer.branches.filter(pk=request.user.branch_id)
                .values_list("name", flat=True)
                .first()
            )
        return Response(data, headers={"Cache-Control": "no-store"})

    def replace(self, retailer, data=None):
        previous = retailer.logo.name
        storage = retailer.logo.storage
        if data is None:
            retailer.logo = None
        else:
            retailer.logo.save(f"{uuid.uuid4().hex}.png", ContentFile(data), save=False)
        retailer.save(update_fields=["logo"])
        # Only clean up files generated by this uploader after the change commits.
        if previous and re.fullmatch(r"retailer_logos/[0-9a-f]{32}\.png", previous):

            def cleanup():
                if not type(retailer).objects.filter(logo=previous).exists():
                    storage.delete(previous)

            transaction.on_commit(cleanup, robust=True)

    def put(self, request):
        retailer = self.retailer(request.user, editing=True)
        upload = request.FILES.get("logo")
        if not upload or upload.size > 2 * 1024 * 1024:
            raise ValidationError({"message": "Choose a logo up to 2 MB."})
        try:
            data = thumbnail(upload)
        except (OSError, ValueError, Image.DecompressionBombError) as exc:
            raise ValidationError(
                {"message": "Choose a valid PNG, JPEG or WebP up to 16 megapixels."}
            ) from exc
        self.replace(retailer, data)
        return self.get(request)

    def delete(self, request):
        retailer = self.retailer(request.user, editing=True)
        self.replace(retailer)
        return self.get(request)
