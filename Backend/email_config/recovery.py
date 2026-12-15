import secrets
from datetime import timedelta

from django.contrib.auth import authenticate
from django.db import transaction
from django.utils import timezone
from django.utils.crypto import salted_hmac
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from .audit import record_platform_email_activity
from .models import SMTPRecoveryCode
from .views import setup_platform_email


def digest(value):
    return salted_hmac("platform-smtp-recovery", value, algorithm="sha256").hexdigest()


def eligible(user):
    return bool(
        user
        and user.is_platform_owner
        and not user.is_deleted
        and not user.retailer_id
        and not user.is_account_locked()
    )


class RecoveryThrottle(SimpleRateThrottle):
    rate = "5/min"

    def get_cache_key(self, request, view):
        return f"smtp:{view.__class__.__name__}:{request.META.get('REMOTE_ADDR')}"


class AccountThrottle(RecoveryThrottle):
    def get_cache_key(self, request, view):
        return "smtp:owner:" + digest(
            str(request.data.get("username", "")).strip().lower()
        )


class GenerateCodes(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [RecoveryThrottle]

    def post(self, request):
        owner = request.user
        password = request.data.get("password")
        if (
            not eligible(owner)
            or not isinstance(password, str)
            or not owner.check_password(password)
        ):
            return Response(
                {"message": "Owner password verification failed."}, status=403
            )

        codes = [secrets.token_hex(16) for _ in range(5)]
        with transaction.atomic():
            type(owner).objects.select_for_update().get(pk=owner.pk)
            SMTPRecoveryCode.objects.filter(owner=owner).delete()
            SMTPRecoveryCode.objects.bulk_create(
                [
                    SMTPRecoveryCode(
                        owner=owner,
                        digest=digest(code),
                        password_stamp=digest(owner.password),
                    )
                    for code in codes
                ]
            )
            record_platform_email_activity(request, 1, "codes_generated")
        return Response({"codes": codes}, headers={"Cache-Control": "no-store"})


class VerifyRecovery(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [RecoveryThrottle, AccountThrottle]

    def post(self, request):
        username, password, code = (
            request.data.get(k) for k in ("username", "password", "code")
        )
        denied = Response(
            {"message": "Invalid owner credentials or recovery code."}, status=403
        )
        if not all(isinstance(v, str) and v for v in (username, password, code)):
            return denied
        owner = authenticate(username=username.strip(), password=password)
        if not eligible(owner):
            return denied
        grant = secrets.token_urlsafe(32)
        expires = timezone.now() + timedelta(minutes=5)
        with transaction.atomic():
            exchanged = SMTPRecoveryCode.objects.filter(
                owner=owner,
                digest=digest(code.strip()),
                expires_at=None,
                password_stamp=digest(owner.password),
            ).update(digest=digest(grant), expires_at=expires)
            if not exchanged:
                return denied
            record_platform_email_activity(request, 1, "code_used", actor=owner)
        return Response({"grant": grant}, headers={"Cache-Control": "no-store"})


class RecoverSMTP(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [RecoveryThrottle]

    def post(self, request):
        token = request.data.get("grant")
        denied = Response(
            {"message": "Recovery access expired. Start again."}, status=403
        )
        if not isinstance(token, str) or not token:
            return denied
        grants = SMTPRecoveryCode.objects.filter(digest=digest(token))
        grant = (
            grants.select_related("owner").filter(expires_at__gt=timezone.now()).first()
        )
        if (
            not grant
            or not eligible(grant.owner)
            or digest(grant.owner.password) != grant.password_stamp
        ):
            return denied

        def consume():
            deleted, _ = grants.filter(
                expires_at__gt=timezone.now(),
                owner__password=grant.owner.password,
                owner__is_active=True,
                owner__is_deleted=False,
                owner__role="platform_owner",
                owner__retailer_id=None,
            ).delete()
            return deleted == 1

        return setup_platform_email(request, grant.owner, consume)
