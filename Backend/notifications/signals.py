from django.db import transaction
from django.db.models.signals import post_save, pre_save
from django.utils import timezone
from django.dispatch import receiver

from subscriptions.models import PaymentHistory

from .models import Notification, NotificationPreferences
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


@receiver(pre_save, sender=Notification)
def choose_delivery(sender, instance, raw, **kwargs):
    if raw or not instance._state.adding:
        return
    prefs = NotificationPreferences.objects.filter(
        user_id=instance.recipient_id
    ).first()
    channel = prefs.channels.get(instance.notification_type, "app") if prefs else "app"
    instance.in_app = channel != "email"
    instance.email_pending = channel in ("email", "both")


@receiver(post_save, sender="expenses.Expense")
def finish_expense_review(sender, instance, raw, **kwargs):
    if not raw and instance.status != "pending_approval":
        Notification.objects.filter(expense=instance, resolved=False).update(
            resolved=True,
            is_read=True,
            read_at=timezone.now(),
            updated_at=timezone.now(),
        )


@receiver(post_save, sender="subscriptions.SubscriptionPause")
def finish_pause_review(sender, instance, raw, **kwargs):
    if not raw:
        reviews = Notification.objects.filter(pause=instance, resolved=False)
        if instance.state == "pending":
            reviews = reviews.exclude(scope="platform")
        elif instance.state == "owner_review":
            reviews = reviews.exclude(scope="retailer")
        reviews.update(
            resolved=True,
            is_read=True,
            read_at=timezone.now(),
            updated_at=timezone.now(),
        )
