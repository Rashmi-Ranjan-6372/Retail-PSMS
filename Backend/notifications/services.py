import logging

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Count, Max, Q
from django.db.models.functions import Coalesce
from django.utils import timezone

from notifications.models import Notification, NotificationPreferences

User = get_user_model()
logger = logging.getLogger(__name__)


# =====================================================
# PLATFORM OWNER VALIDATION
# =====================================================


def is_platform_owner(user):

    return (
        user is not None
        and user.is_authenticated
        and user.is_active
        and (user.is_superuser or getattr(user, "role", None) == "platform_owner")
    )


# =====================================================
# RECIPIENT VALIDATION
# =====================================================


def validate_platform_recipient(user):

    if not is_platform_owner(user):
        raise ValidationError("Notification recipient must be a Platform Owner.")


def validate_retailer_recipient(user, retailer):

    if not user or not user.is_authenticated or not user.is_active:
        raise ValidationError("Invalid or inactive notification recipient.")

    if is_platform_owner(user):
        raise ValidationError(
            "Platform Owner cannot receive retailer-scoped notifications."
        )

    if not user.retailer_id or user.retailer_id != retailer.id:
        raise ValidationError("Recipient does not belong to this retailer.")


def validate_branch(branch, retailer):

    if branch is None:
        return

    if (
        branch.retailer_id != retailer.id
        or not branch.is_active
        or branch.deleted_at is not None
    ):
        raise ValidationError(
            "Branch must be active and belong to the selected retailer."
        )


# =====================================================
# CREATE PLATFORM OWNER NOTIFICATION
# =====================================================


@transaction.atomic
def create_platform_notification(
    title,
    message,
    notification_type="general",
    priority="normal",
    recipient=None,
    deduplicate=False,
):

    if recipient is not None:
        recipients = [recipient]
    else:
        recipients = User.objects.filter(
            Q(is_superuser=True) | Q(role="platform_owner"),
            is_active=True,
        ).distinct()

    notifications = []

    for user in recipients:

        validate_platform_recipient(user)

        fields = dict(
            scope="platform",
            retailer=None,
            branch=None,
            recipient=user,
            title=title,
            message=message,
            notification_type=notification_type,
            priority=priority,
        )
        if deduplicate:
            notification, _ = Notification.objects.get_or_create(**fields)
        else:
            notification = Notification.objects.create(**fields)

        notifications.append(notification)

    return notifications


def notify_platform_backup_failure(backup_type, backup_scope):
    try:
        create_platform_notification(
            title="Backup failed",
            message=(
                f"The {backup_type} {backup_scope} backup failed on "
                f"{timezone.localdate():%d %b %Y}. Check Backup History for details."
            ),
            notification_type="backup_failed",
            priority="high",
            deduplicate=True,
        )
    except Exception:
        logger.exception("Could not record a platform backup failure notification.")


# =====================================================
# CREATE RETAILER NOTIFICATION
# =====================================================


@transaction.atomic
def create_retailer_notification(
    retailer,
    title,
    message,
    recipients,
    notification_type="general",
    priority="normal",
    branch=None,
    expense=None,
):

    validate_branch(branch, retailer)

    notifications = []

    for user in recipients:

        validate_retailer_recipient(user, retailer)

        notification = Notification.objects.create(
            scope="retailer",
            expense=expense,
            retailer=retailer,
            branch=branch,
            recipient=user,
            title=title,
            message=message,
            notification_type=notification_type,
            priority=priority,
        )

        notifications.append(notification)

    return notifications


# =====================================================
# CREATE NOTIFICATION FOR ALL RETAILER USERS
# =====================================================


@transaction.atomic
def create_notification_for_all_retailer_users(
    retailer,
    title,
    message,
    notification_type="general",
    priority="normal",
    branch=None,
):

    validate_branch(branch, retailer)

    users = User.objects.filter(
        retailer_id=retailer.id,
        is_active=True,
    )

    if branch is not None:
        users = users.filter(branch_id=branch.id)

    return create_retailer_notification(
        retailer=retailer,
        title=title,
        message=message,
        recipients=users,
        notification_type=notification_type,
        priority=priority,
        branch=branch,
    )


# =====================================================
# MARK SINGLE NOTIFICATION AS READ
# =====================================================


@transaction.atomic
def mark_notification_as_read(notification_id, user):

    notification = (
        get_user_notifications(user, "all").filter(pk=notification_id).first()
    )

    if notification is None:
        raise ValidationError("Notification not found.")

    if not notification.is_read:
        notification.is_read = True
        notification.read_at = timezone.now()

        notification.save(
            update_fields=[
                "is_read",
                "read_at",
                "updated_at",
            ]
        )

    return notification


# =====================================================
# MARK ALL NOTIFICATIONS AS READ
# =====================================================


@transaction.atomic
def mark_all_notifications_as_read(user):

    return (
        get_user_notifications(user)
        .filter(is_read=False)
        .update(
            updated_at=timezone.now(),
            is_read=True,
            read_at=timezone.now(),
        )
    )


# =====================================================
# DELETE SINGLE NOTIFICATION
# =====================================================


def delete_notification(notification_id, user):

    notification = (
        get_user_notifications(user, "all").filter(pk=notification_id).first()
    )

    if notification is None:
        raise ValidationError("Notification not found.")

    notification.deleted_at = timezone.now()
    notification.save(update_fields=["deleted_at", "updated_at"])

    return True


# =====================================================
# GET UNREAD NOTIFICATION COUNT
# =====================================================


def get_unread_notification_count(user):
    return get_user_notifications(user).filter(is_read=False).count()


def get_user_notifications(user, folder="inbox"):
    rows = (
        Notification.objects.filter(recipient=user, in_app=True)
        .select_related("retailer", "branch", "recipient", "pause")
        .order_by("-pinned", "-created_at")
    )
    if folder == "trash":
        return rows.filter(deleted_at__isnull=False)
    rows = rows.filter(deleted_at=None)
    if folder == "all":
        return rows
    if folder == "archive":
        return rows.filter(archived=True)
    rows = rows.filter(archived=False)
    if folder == "snoozed":
        return rows.filter(snoozed_until__gt=timezone.now())
    # A due reminder returns near the top even if the original message is old.
    return (
        rows.exclude(snoozed_until__gt=timezone.now())
        .alias(received=Coalesce("snoozed_until", "created_at"))
        .order_by("-pinned", "-received")
    )


def notification_summary(user):
    pending = Q(expense__isnull=False) | Q(pause__isnull=False)
    summary = get_user_notifications(user).aggregate(
        unread_count=Count("pk", filter=Q(is_read=False)),
        latest_unread_at=Max(Coalesce("snoozed_until", "created_at"), filter=Q(is_read=False)),
        resolved_count=Count("pk", filter=Q(resolved=True)),
        pending=Count("pk", filter=pending & Q(resolved=False)),
        total=Count("pk"),
    )
    summary["resolved"] = summary.pop("resolved_count")
    summary["latest"] = Notification.objects.filter(recipient=user).aggregate(
        latest=Max("updated_at")
    )["latest"]
    prefs = NotificationPreferences.objects.filter(user=user).first()
    summary["quiet"] = bool(prefs and prefs.quiet())
    return summary
