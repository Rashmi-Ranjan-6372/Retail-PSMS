from django.db import transaction
from django.db.models.signals import post_save
from django.dispatch import receiver

from subscriptions.models import PaymentHistory

from .services import create_platform_notification


@receiver(post_save, sender=PaymentHistory)
def notify_failed_payment(sender, instance, raw, using, **kwargs):
    if raw or instance.payment_status != "failed":
        return

    def notify():
        create_platform_notification(
            title="Subscription payment failed",
            message=f"Payment #{instance.pk} failed for {instance.retailer.name}.",
            notification_type="payment_failed",
            priority="high",
            deduplicate=True,
        )

    transaction.on_commit(notify, using=using, robust=True)
