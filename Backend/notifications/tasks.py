import logging
from datetime import timedelta

from celery import shared_task
from django.utils import timezone

from subscriptions.models import RetailerSubscription

from .services import create_platform_notification

logger = logging.getLogger(__name__)


@shared_task
def notify_expiring_subscriptions():
    today = timezone.localdate()
    subscriptions = RetailerSubscription.objects.filter(
        status="active",
        cancelled_at__isnull=True,
        start_date__lte=today,
        expiry_date__range=(today, today + timedelta(days=7)),
    ).select_related("retailer")

    for subscription in subscriptions.iterator():
        create_platform_notification(
            title="Subscription expiring",
            message=(
                f"{subscription.retailer.name}'s subscription (#{subscription.pk}) "
                f"expires on {subscription.expiry_date:%d %b %Y}."
            ),
            notification_type="subscription_expiring",
            priority="high",
            deduplicate=True,
        )


@shared_task
def deliver_notifications():
    from email_config.services.email_service import (
        send_platform_email,
        send_retailer_email,
    )
    from .models import Notification, NotificationPreferences

    now = timezone.now()
    Notification.objects.filter(deleted_at__lt=now - timedelta(days=30)).delete()
    pending = Notification.objects.filter(email_pending=True, deleted_at=None).exclude(
        snoozed_until__gt=now
    )
    for item in pending.select_related("recipient", "retailer").iterator():
        prefs = NotificationPreferences.objects.filter(user=item.recipient).first()
        if prefs and prefs.quiet():
            continue
        if not pending.filter(pk=item.pk).update(email_pending=False):
            continue
        user = item.recipient
        if (
            not user.is_active
            or user.is_deleted
            or user.retailer_id != item.retailer_id
        ):
            continue
        if not prefs or prefs.channels.get(item.notification_type) not in (
            "email",
            "both",
        ):
            Notification.objects.filter(pk=item.pk).update(in_app=True)
            continue
        try:
            args = (item.title, item.message, [user.email])
            if item.scope == "platform":
                sent = send_platform_email(*args)
            else:
                sent = send_retailer_email(item.retailer, *args)
            if not sent:
                raise RuntimeError("Email delivery failed")
        except Exception:
            logger.exception("Could not deliver notification %s", item.pk)
            Notification.objects.filter(pk=item.pk).update(in_app=True, updated_at=now)
