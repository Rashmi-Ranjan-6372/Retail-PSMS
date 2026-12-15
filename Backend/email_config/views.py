import logging
from copy import copy

from cryptography.fernet import InvalidToken
from django.core.exceptions import ImproperlyConfigured
from django.db import transaction

from django.core.mail import EmailMessage, get_connection
from django.utils import timezone

from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from accounts.models import Retailer

from .audit import record_platform_email_activity
from .models import PlatformEmailConfiguration, RetailerEmailConfiguration

from .serializers import (
    PlatformEmailConfigurationSerializer,
    RetailerEmailConfigurationSerializer,
)

from .encryption import decrypt_password, encrypt_password

logger = logging.getLogger(__name__)


def is_platform_owner(user):
    return user.is_authenticated and (
        user.is_superuser or user.role == "platform_owner"
    )


def is_retailer_superadmin(user):
    return (
        user.is_authenticated
        and user.role == "superadmin"
        and user.retailer_id is not None
        and user.is_active
        and not user.is_deleted
    )


def send_smtp_test(configuration, recipient_email):

    password = decrypt_password(configuration.encrypted_email_host_password)

    connection = get_connection(
        backend="django.core.mail.backends.smtp.EmailBackend",
        host=configuration.smtp_host,
        port=configuration.smtp_port,
        username=configuration.email_host_user,
        password=password,
        use_tls=configuration.use_tls,
        use_ssl=configuration.use_ssl,
        timeout=20,
        fail_silently=False,
    )

    email = EmailMessage(
        subject="PSMS SMTP Configuration Test",
        body=("Congratulations! Your SMTP configuration " "is working correctly."),
        from_email=configuration.from_email,
        to=[recipient_email],
        connection=connection,
    )

    try:
        sent = email.send(fail_silently=False)

        if sent != 1:
            raise OSError("Test email was not sent.")
    finally:
        connection.close()


def test_smtp(configuration, recipient_email):
    send_smtp_test(configuration, recipient_email)
    configuration.is_verified = True
    configuration.last_tested_at = timezone.now()
    configuration.save(update_fields=["is_verified", "last_tested_at", "updated_at"])
    return True


class PlatformSMTPSetupAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not is_platform_owner(request.user):
            return Response({"message": "Permission denied."}, status=403)

        return setup_platform_email(request, request.user)


def setup_platform_email(request, actor, consume_grant=None):
    current = PlatformEmailConfiguration.objects.filter(pk=1).first()
    serializer = PlatformEmailConfigurationSerializer(current, data=request.data)
    if not serializer.is_valid():
        return Response({"errors": serializer.errors}, status=400)

    fields = dict(serializer.validated_data)
    password = fields.pop("smtp_password", None)
    candidate = copy(current) if current else PlatformEmailConfiguration(pk=1)
    for field, value in fields.items():
        setattr(candidate, field, value)
    if not (candidate.use_tls or candidate.use_ssl):
        return Response({"message": "Choose STARTTLS or SSL/TLS."}, status=400)
    if not password and (consume_grant or not current or any(
        getattr(current, key) != getattr(candidate, key)
        for key in ("smtp_host", "smtp_port", "email_host_user", "use_tls", "use_ssl")
    )):
        return Response({"message": "Enter the SMTP password for this connection."}, status=400)

    try:
        if password:
            if candidate.smtp_host.lower() == "smtp.gmail.com":
                password = password.replace(" ", "")
            candidate.encrypted_email_host_password = encrypt_password(password)
        else:
            candidate.encrypted_email_host_password = current.encrypted_email_host_password
        # Keep network I/O outside the database transaction.
        send_smtp_test(candidate, candidate.email_host_user)
    except (InvalidToken, ImproperlyConfigured, ValueError):
        return Response({"message": "Check the SMTP encryption key and re-enter the password."}, status=400)
    except OSError:
        return Response({"message": "SMTP test failed. Check the server, port and credentials."}, status=400)

    with transaction.atomic():
        latest = PlatformEmailConfiguration.objects.select_for_update().filter(pk=1).first()
        if (latest and latest.updated_at) != (current and current.updated_at):
            return Response({"message": "Settings changed during testing. Reload and try again."}, status=409)
        if consume_grant and not consume_grant():
            return Response({"message": "Recovery access expired. Start again."}, status=403)
        candidate.is_verified = candidate.is_active = True
        candidate.last_tested_at = timezone.now()
        candidate.save(force_insert=latest is None, force_update=latest is not None)
        record_platform_email_activity(
            request, candidate.pk, "recovered" if consume_grant else "tested_and_activated",
            actor=actor,
        )

    if consume_grant:
        return Response({"success": True})
    return Response({"success": True, "data": PlatformEmailConfigurationSerializer(candidate).data})


class PlatformEmailConfigurationAPIView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        if not is_platform_owner(request.user):
            return Response(
                {"success": False, "message": "Permission denied."},
                status=status.HTTP_403_FORBIDDEN,
            )

        configuration = PlatformEmailConfiguration.objects.filter(pk=1).first()

        if not configuration:
            return Response(
                {
                    "success": True,
                    "message": "Platform SMTP configuration not found.",
                    "data": None,
                }
            )

        serializer = PlatformEmailConfigurationSerializer(configuration)

        return Response(
            {
                "success": True,
                "message": "Platform SMTP configuration retrieved successfully.",
                "data": serializer.data,
            }
        )

    def post(self, request):

        if not is_platform_owner(request.user):
            return Response(
                {"success": False, "message": "Permission denied."},
                status=status.HTTP_403_FORBIDDEN,
            )

        configuration = PlatformEmailConfiguration.objects.filter(pk=1).first()

        serializer = PlatformEmailConfigurationSerializer(
            configuration, data=request.data
        )

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Validation failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        was_active = configuration.is_active if configuration else False
        saved = serializer.save()
        event = "updated" if configuration else "created"
        if was_active and not saved.is_active:
            event = "updated_and_deactivated"
        record_platform_email_activity(request, saved.pk, event)

        return Response(
            {
                "success": True,
                "message": "Platform SMTP configuration saved successfully. Please test it before activation.",
                "data": serializer.data,
            },
            status=status.HTTP_200_OK if configuration else status.HTTP_201_CREATED,
        )

    def put(self, request):

        if not is_platform_owner(request.user):
            return Response(
                {"success": False, "message": "Permission denied."},
                status=status.HTTP_403_FORBIDDEN,
            )

        configuration = PlatformEmailConfiguration.objects.filter(pk=1).first()

        if not configuration:
            return Response(
                {"success": False, "message": "Platform SMTP configuration not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = PlatformEmailConfigurationSerializer(
            configuration, data=request.data, partial=True
        )

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Validation failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        was_active = configuration.is_active
        saved = serializer.save()
        if was_active != saved.is_active:
            if saved.is_active:
                event = "activated"
            else:
                event = (
                    "deactivated"
                    if set(serializer.validated_data) == {"is_active"}
                    else "updated_and_deactivated"
                )
        else:
            event = "updated"
        record_platform_email_activity(request, saved.pk, event)

        return Response(
            {
                "success": True,
                "message": "Platform SMTP configuration updated successfully.",
                "data": serializer.data,
            }
        )

    def delete(self, request):

        if not is_platform_owner(request.user):
            return Response(
                {"success": False, "message": "Permission denied."},
                status=status.HTTP_403_FORBIDDEN,
            )

        configuration = PlatformEmailConfiguration.objects.filter(pk=1).first()

        if not configuration:
            return Response(
                {"success": False, "message": "Platform SMTP configuration not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        configuration_id = configuration.pk
        configuration.delete()
        record_platform_email_activity(request, configuration_id, "deleted")

        return Response(
            {
                "success": True,
                "message": "Platform SMTP configuration deleted successfully.",
            }
        )


class RetailerEmailConfigurationAPIView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        if not is_retailer_superadmin(request.user):
            return Response(
                {"success": False, "message": "Permission denied."},
                status=status.HTTP_403_FORBIDDEN,
            )

        configuration = RetailerEmailConfiguration.objects.filter(
            retailer_id=request.user.retailer_id
        ).first()

        if not configuration:
            return Response(
                {
                    "success": True,
                    "message": "Retailer SMTP configuration not found.",
                    "data": None,
                }
            )

        serializer = RetailerEmailConfigurationSerializer(configuration)

        return Response(
            {
                "success": True,
                "message": "Retailer SMTP configuration retrieved successfully.",
                "data": serializer.data,
            }
        )

    def post(self, request):

        if not is_retailer_superadmin(request.user):
            return Response(
                {"success": False, "message": "Permission denied."},
                status=status.HTTP_403_FORBIDDEN,
            )

        configuration = RetailerEmailConfiguration.objects.filter(
            retailer_id=request.user.retailer_id
        ).first()

        serializer = RetailerEmailConfigurationSerializer(
            configuration, data=request.data
        )

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Validation failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer.save(retailer=request.user.retailer)

        return Response(
            {
                "success": True,
                "message": "Retailer SMTP configuration saved successfully. Please test it before activation.",
                "data": serializer.data,
            },
            status=status.HTTP_200_OK if configuration else status.HTTP_201_CREATED,
        )

    def put(self, request):

        if not is_retailer_superadmin(request.user):
            return Response(
                {"success": False, "message": "Permission denied."},
                status=status.HTTP_403_FORBIDDEN,
            )

        configuration = RetailerEmailConfiguration.objects.filter(
            retailer_id=request.user.retailer_id
        ).first()

        if not configuration:
            return Response(
                {"success": False, "message": "Retailer SMTP configuration not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = RetailerEmailConfigurationSerializer(
            configuration, data=request.data, partial=True
        )

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Validation failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer.save()

        return Response(
            {
                "success": True,
                "message": "Retailer SMTP configuration updated successfully.",
                "data": serializer.data,
            }
        )

    def delete(self, request):

        if not is_retailer_superadmin(request.user):
            return Response(
                {"success": False, "message": "Permission denied."},
                status=status.HTTP_403_FORBIDDEN,
            )

        configuration = RetailerEmailConfiguration.objects.filter(
            retailer_id=request.user.retailer_id
        ).first()

        if not configuration:
            return Response(
                {"success": False, "message": "Retailer SMTP configuration not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        configuration.delete()

        return Response(
            {
                "success": True,
                "message": "Retailer SMTP configuration deleted successfully.",
            }
        )


class PlatformSMTPTestAPIView(APIView):

    permission_classes = [IsAuthenticated]

    def post(self, request):

        if not is_platform_owner(request.user):
            return Response(
                {"success": False, "message": "Permission denied."},
                status=status.HTTP_403_FORBIDDEN,
            )

        configuration = PlatformEmailConfiguration.objects.filter(pk=1).first()

        if not configuration:
            return Response(
                {"success": False, "message": "Platform SMTP configuration not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        recipient = request.data.get("recipient_email") or request.user.email

        if not recipient:
            return Response(
                {"success": False, "message": "Please provide a recipient_email."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            test_smtp(configuration, recipient)
            record_platform_email_activity(request, configuration.pk, "test_sent")

            return Response(
                {
                    "success": True,
                    "message": "Platform SMTP test email sent successfully. Configuration is verified.",
                    "data": {"last_tested_at": configuration.last_tested_at},
                }
            )

        except Exception:
            logger.exception("Platform SMTP test failed.")

            return Response(
                {
                    "success": False,
                    "message": "SMTP test failed. Check the host, port, credentials and email provider settings.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )


class RetailerSMTPTestAPIView(APIView):

    permission_classes = [IsAuthenticated]

    def post(self, request):

        if not is_retailer_superadmin(request.user):
            return Response(
                {"success": False, "message": "Permission denied."},
                status=status.HTTP_403_FORBIDDEN,
            )

        configuration = RetailerEmailConfiguration.objects.filter(
            retailer_id=request.user.retailer_id
        ).first()

        if not configuration:
            return Response(
                {"success": False, "message": "Retailer SMTP configuration not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        recipient = request.data.get("recipient_email") or request.user.email

        if not recipient:
            return Response(
                {"success": False, "message": "Please provide a recipient_email."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            test_smtp(configuration, recipient)

            return Response(
                {
                    "success": True,
                    "message": "Retailer SMTP test email sent successfully. Configuration is verified.",
                    "data": {"last_tested_at": configuration.last_tested_at},
                }
            )

        except Exception:
            logger.exception("Retailer SMTP test failed.")

            return Response(
                {
                    "success": False,
                    "message": "SMTP test failed. Check the host, port, credentials and email provider settings.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
