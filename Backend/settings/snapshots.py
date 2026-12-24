from config.pagination import paginate
from .fsm import change_frequency
from datetime import timedelta

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Retailer
from accounts.permissions import IsRetailerOwner
from accounts.views import create_audit_log
from subscriptions.utils import check_subscription_write_access
from .models import GeneralSetting, SettingsSchedule, SettingsSnapshot
from .serializers.serializers import GeneralSettingSerializer
from .services.services import GeneralSettingService

FIELDS = (
    "currency",
    "timezone",
    "low_stock_limit",
    "enable_gst",
    "enable_barcode",
    "enable_expiry_alert",
    "enable_loose_sale",
    "enable_negative_stock",
)
INTERVAL = {"daily": timedelta(days=1), "weekly": timedelta(days=7)}


@transaction.atomic
def snapshot(retailer, source):
    Retailer.objects.select_for_update().get(pk=retailer.pk)
    current = (
        GeneralSetting.objects.select_for_update().filter(retailer=retailer).first()
        or GeneralSetting()
    )
    rows = SettingsSnapshot.objects.filter(retailer=retailer)
    saved = rows.create(
        retailer=retailer,
        source=source,
        values={key: getattr(current, key) for key in FIELDS},
    )
    expired = list(rows.values_list("pk", flat=True)[30:])
    if expired:
        rows.filter(pk__in=expired).delete()
    return saved


class SettingsBackups(APIView):
    permission_classes = [IsRetailerOwner]

    def get(self, request):
        rows = SettingsSnapshot.objects.filter(retailer=request.user.retailer)
        rows, pagination = paginate(request, rows)
        return Response(
            {
                **pagination,
                "data": list(rows.values("id", "created_at", "source", "values")),
            }
        )

    def post(self, request):
        row = snapshot(request.user.retailer, "Manual")
        create_audit_log(
            request.user,
            "create",
            "SettingsSnapshot",
            row.pk,
            "Saved settings backup",
            request,
        )
        return Response({"id": row.pk}, status=201)


class RestoreSettings(APIView):
    permission_classes = [IsRetailerOwner]

    @transaction.atomic
    def post(self, request, pk):
        shop = request.user.retailer
        check_subscription_write_access(shop)
        row = get_object_or_404(SettingsSnapshot, retailer=shop, pk=pk)
        form = GeneralSettingSerializer(data=row.values)
        form.is_valid(raise_exception=True)
        snapshot(shop, "Before restore")
        current, _ = GeneralSettingService.create_or_update_settings(
            shop, form.validated_data, request.user
        )
        create_audit_log(
            request.user,
            "update",
            "GeneralSetting",
            current.pk,
            f"Restored settings backup {pk}",
            request,
        )
        return Response({"data": GeneralSettingSerializer(current).data})


class BackupFrequency(serializers.Serializer):
    frequency = serializers.ChoiceField(choices=["off", *INTERVAL])


class SettingsBackupSchedule(APIView):
    permission_classes = [IsRetailerOwner]

    def get(self, request):
        row = (
            SettingsSchedule.objects.filter(retailer=request.user.retailer).first()
            or SettingsSchedule()
        )
        return Response({"frequency": row.frequency, "next_run": row.next_run})

    @transaction.atomic
    def put(self, request):
        form = BackupFrequency(data=request.data)
        form.is_valid(raise_exception=True)
        frequency = form.validated_data["frequency"]
        row, _ = SettingsSchedule.objects.select_for_update().get_or_create(
            retailer=request.user.retailer
        )
        change_frequency(row, frequency)
        row.next_run = None
        if frequency in INTERVAL:
            row.next_run = timezone.now() + INTERVAL[frequency]
        row.save(update_fields=["frequency", "next_run"])
        create_audit_log(
            request.user,
            "update",
            "SettingsSchedule",
            row.pk,
            f"Settings backup frequency set to {frequency}",
            request,
        )
        return self.get(request)
