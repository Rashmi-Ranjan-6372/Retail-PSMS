"""Pause dates use local calendar days. The resume date is the first working day."""

from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from accounts.models import User
from notifications.models import Notification
from .models import RetailerSubscription, SubscriptionPause

OPEN = ("owner_review", "pending", "scheduled", "paused")


def notify(pause):
    sub = pause.subscription
    recipients = (
        User.objects.filter(is_active=True, is_deleted=False)
        .filter(
            Q(retailer=sub.retailer, role="superadmin")
            | Q(pk=pause.requested_by_id)
            | Q(is_superuser=True)
        )
        .distinct()
    )
    for user in recipients:
        platform = user.is_superuser
        Notification.objects.create(
            pause=(
                pause
                if (
                    (platform and pause.state == "pending")
                    or (
                        not platform
                        and user.role == "superadmin"
                        and pause.state == "owner_review"
                    )
                )
                else None
            ),
            recipient=user,
            scope="platform" if platform else "retailer",
            retailer=None if platform else sub.retailer,
            title=f"Subscription pause · {pause.get_state_display()}",
            message=f"{sub.retailer.name} · Request #{pause.pk} · {pause.start} to {pause.resumed_on or pause.resume_on}",
        )


def allowance(sub, today):
    rules = sub.pause_rules
    completed = sub.pauses.filter(cycle=sub.pause_cycle, state="resumed")
    used = sum(completed.values_list("used_days", flat=True))
    attempts = completed.count()
    last = completed.first()
    earliest = today
    if last:
        earliest = max(today, last.resumed_on + timedelta(days=rules["cooldown"]))
    available = max(0, rules["days"] - used)
    reason = ""
    if not sub.is_active() or sub.cancelled_at:
        reason = "Only an active subscription can be paused."
    elif not rules["enabled"]:
        reason = "Pauses are disabled for this plan."
    elif attempts >= rules["attempts"]:
        reason = "Pause attempt limit reached for this billing cycle."
    elif available < rules["minimum"]:
        reason = "Insufficient pause days left in this billing cycle."
    elif earliest > sub.expiry_date:
        reason = "The cooldown ends after this subscription expires."
    return dict(
        rules=rules,
        attempts=attempts,
        used=used,
        remaining=available,
        earliest=earliest,
        maximum=min(available, rules["maximum"]),
        blocked=reason,
    )


def check_dates(sub, start, end, today, exception=False):
    if not sub.is_active() or sub.cancelled_at:
        raise ValidationError("Only an active subscription can be paused.")
    if not today <= start <= sub.expiry_date:
        raise ValidationError(
            "Choose a start date from today through the subscription expiry date."
        )
    if exception:
        return
    limits = allowance(sub, today)
    if limits["blocked"]:
        raise ValidationError(limits["blocked"])
    if start < limits["earliest"]:
        raise ValidationError(f"The next eligible date is {limits['earliest']}.")
    if not limits["rules"]["minimum"] <= (end - start).days <= limits["maximum"]:
        raise ValidationError(
            "Duration is outside this plan's remaining pause allowance."
        )


def resume(pause, today, user=None):
    sub = pause.subscription
    if pause.state != "paused" or sub.status != "paused":
        raise ValidationError("This subscription is not currently paused.")
    pause.resumed_on = min(today, pause.resume_on)
    pause.used_days = max(0, (pause.resumed_on - pause.start).days)
    pause.resumed_by = user
    pause.state = "resumed"
    pause.save()
    sub.expiry_date += timedelta(days=pause.used_days)
    sub.status = "active" if sub.expiry_date >= today else "expired"
    sub.save(update_fields=["expiry_date", "status", "updated_at"])
    notify(pause)


def apply_dates(pause, today):
    sub = pause.subscription
    if pause.state in ("owner_review", "pending") and pause.start < today:
        pause.state = "cancelled"
        pause.decision = "Start date passed before approval."
        pause.save()
        notify(pause)
    if pause.state == "scheduled" and pause.start <= today:
        if sub.status != "active" or sub.cancelled_at or sub.expiry_date < pause.start:
            pause.state = "cancelled"
            pause.decision = "Subscription is no longer eligible."
        else:
            sub.status = "paused"
            sub.save(update_fields=["status", "updated_at"])
            pause.state = "paused"
        pause.save()
        notify(pause)
    if pause.state == "paused" and pause.resume_on <= today:
        resume(pause, today)


def sync_pauses(retailer_id=None):
    today = timezone.localdate()
    due = SubscriptionPause.objects.filter(
        Q(state="scheduled", start__lte=today)
        | Q(state="paused", resume_on__lte=today)
        | Q(state__in=["owner_review", "pending"], start__lt=today)
    )
    if retailer_id:
        due = due.filter(subscription__retailer_id=retailer_id)
    for sub_id in list(due.values_list("subscription_id", flat=True)):
        with transaction.atomic():
            sub = RetailerSubscription.objects.select_for_update().get(pk=sub_id)
            pause = sub.pauses.filter(state__in=OPEN).first()
            if pause:
                apply_dates(pause, today)


def request_pause(sub, user, data):
    if sub.pauses.filter(state__in=OPEN).exists():
        raise ValidationError("There is already an open pause request.")
    today = timezone.localdate()
    start = data["start"]
    if start > sub.expiry_date:
        raise ValidationError("The pause cannot start after expiry.")
    end = start + timedelta(days=data["days"])
    platform = user.is_superuser
    exception = data.get("exception", False)
    if exception and not platform:
        raise PermissionDenied()
    check_dates(sub, start, end, today, exception)
    state = "scheduled"
    if not platform:
        if user.role == "admin":
            state = "owner_review"
        elif sub.pause_rules["approval"]:
            state = "pending"
    pause = sub.pauses.create(
        cycle=sub.pause_cycle,
        requested_by=user,
        reason=data["reason"],
        start=start,
        resume_on=end,
        exception=exception,
        state=state,
        owner=user if not platform and user.role == "superadmin" else None,
        reviewer=user if platform else None,
    )
    if state == "scheduled" and start == today:
        apply_dates(pause, today)
    else:
        notify(pause)


def review_pause(sub, user, data):
    pause = sub.pauses.filter(pk=data["pause"], state__in=OPEN).first()
    if not pause:
        raise ValidationError("Request already processed. Refresh the page.")
    action = data["action"]
    platform = user.is_superuser
    owner = user.role == "superadmin"
    today = timezone.localdate()
    if action == "resume":
        if not (platform or owner):
            raise PermissionDenied()
        resume(pause, today, user)
        return
    if action == "cancel":
        if pause.state == "paused" or not (
            owner or platform or user.pk == pause.requested_by_id
        ):
            raise PermissionDenied()
        pause.state = "cancelled"
    else:
        if pause.state == "owner_review" and owner and not platform:
            pause.owner = user
        elif pause.state == "pending" and platform:
            pause.reviewer = user
        else:
            raise PermissionDenied("This request is awaiting a different reviewer.")
        if action == "reject":
            pause.decision = data["reason"]
            pause.state = "rejected"
        else:
            check_dates(sub, pause.start, pause.resume_on, today)
            needs_review = sub.pause_rules["approval"] and not platform
            pause.state = "pending" if needs_review else "scheduled"
    pause.save()
    if pause.state == "scheduled" and pause.start == today:
        apply_dates(pause, today)
    else:
        notify(pause)
