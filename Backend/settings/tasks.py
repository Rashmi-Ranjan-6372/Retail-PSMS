from celery import shared_task
from django.db import transaction
from django.utils import timezone

from .models import SettingsSchedule
from .snapshots import INTERVAL, snapshot


@shared_task
def run_settings_backups():
    now = timezone.now()
    due = SettingsSchedule.objects.filter(next_run__lte=now, retailer__is_active=True,
                                          retailer__is_deleted=False, frequency__in=INTERVAL)
    for pk in due.values_list("pk", flat=True):
        with transaction.atomic():
            row = due.select_for_update().filter(pk=pk).first()
            if row:
                snapshot(row.retailer, "Scheduled")
                row.next_run = now + INTERVAL[row.frequency]
                row.save(update_fields=["next_run"])
