from datetime import timedelta

from celery import shared_task
from django.utils import timezone

from subscriptions.models import RetailerSubscription

from .services import create_platform_notification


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
