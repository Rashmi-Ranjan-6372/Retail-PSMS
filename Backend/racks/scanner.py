"""Short-lived scanner connections. A scan selects a location and never changes stock."""

from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminOrStaff
from .access import accessible_branches
from .models import PhoneScanner, StorageLocation


class ScanInput(serializers.Serializer):
    action = serializers.ChoiceField(
        choices=["start", "pair", "listen", "send", "read", "stop", "close"]
    )
    branch = serializers.IntegerField(min_value=1, max_value=2147483647)
    session = serializers.UUIDField(required=False)
    location = serializers.IntegerField(
        min_value=1, max_value=2147483647, required=False
    )


class PhoneScannerView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrStaff]

    @transaction.atomic
    def post(self, request):
        form = ScanInput(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        action = data["action"]
        branch = (
            accessible_branches(request.user)
            .filter(pk=data["branch"], is_active=True, deleted_at__isnull=True)
            .first()
        )
        if not branch:
            raise NotFound("Choose an accessible branch.")
        now = timezone.now()
        if action == "start":
            PhoneScanner.objects.filter(expires__lte=now).delete()
            session = PhoneScanner.objects.create(
                user=request.user, branch=branch, expires=now + timedelta(minutes=2)
            )
            return Response({"session": session.pk}, status=201)

        session = (
            PhoneScanner.objects.select_for_update()
            .filter(
                pk=data.get("session"),
                user=request.user,
                branch=branch,
                expires__gt=now,
            )
            .first()
        )
        if not session:
            raise NotFound(
                "Connection expired or unavailable. Pair again using the same account and branch."
            )
        if action == "close":
            session.delete()
            return Response({"closed": True})
        if action == "pair":
            if session.paired:
                raise serializers.ValidationError("This pairing code was already used.")
            session.paired = True
            session.expires = now + timedelta(minutes=15)
        elif action == "send":
            if not session.paired or not session.waiting:
                raise serializers.ValidationError(
                    "Open Scan QR on the laptop before scanning a label."
                )
            location = StorageLocation.objects.filter(
                pk=data.get("location"), branch=branch, is_active=True
            ).first()
            if not location:
                raise serializers.ValidationError(
                    "This label is inactive or belongs to another branch."
                )
            session.location = location
            session.waiting = False
        elif action == "read":
            location = session.location_id
            if location:
                session.location = None
                session.save(update_fields=["location"])
            return Response({"paired": session.paired, "location": location})
        else:
            session.location = None
            session.waiting = action == "listen"
        session.save()
        return Response({"paired": session.paired})
