from datetime import timedelta

from celery import shared_task
from inventory.invoice_jobs import process_invoice  # noqa: F401 - register the OCR task with Celery
from django.db.models import Q
from django.utils import timezone

from accounts.models import User
from inventory.models import StockBatch
from inventory.utils.expiry_checker import mark_expired_batches
from notifications.models import Notification


@shared_task
def check_batch_expiry():
    """Mark old stock even if alerts are disabled. Notify each admin once per milestone."""
    mark_expired_batches()
    today = timezone.localdate()
    dates = [today + timedelta(days=days) for days in (90, 60, 30, 7, -1)]
    batches = (
        StockBatch.objects.filter(
            expiry_date__in=dates,
            available_qty__gt=0,
            branch__is_active=True,
            branch__deleted_at=None,
        )
        .exclude(retailer__general_setting__enable_expiry_alert=False)
        .select_related("product", "branch")
    )

    for batch in batches.iterator():
        days = (batch.expiry_date - today).days
        title = "Stock expired" if days < 0 else f"Stock expires in {days} days"
        message = (
            f"{batch.product.name} · Batch {batch.batch_no} · {batch.branch.name} · "
            f"Expiry {batch.expiry_date} · Stock #{batch.pk}"
        )
        admins = User.objects.filter(
            Q(role="superadmin") | Q(role="admin", branch=batch.branch),
            retailer_id=batch.retailer_id,
            is_active=True,
            is_deleted=False,
        )
        for admin in admins:
            Notification.objects.get_or_create(
                scope="retailer",
                recipient=admin,
                retailer_id=batch.retailer_id,
                branch=batch.branch,
                title=title,
                message=message,
                notification_type="expired_product" if days < 0 else "expiry_soon",
                defaults={"priority": "high" if days <= 7 else "normal"},
            )


@shared_task
def daily_branch_checks():
    from django.db import transaction
    from rest_framework.exceptions import PermissionDenied
    from inventory.access import check_inventory_write
    from inventory.models import OrderSchedule, Payment
    from branches.models import Branch
    from inventory.services.operations_service import generate_orders

    today = timezone.localdate()
    schedules = OrderSchedule.objects.filter(
        enabled=True,
        branch__is_active=True,
        branch__deleted_at=None,
        created_by__is_active=True,
        created_by__is_deleted=False,
    )
    for key, branch_id in schedules.exclude(last_run=today).values_list("pk", "branch_id"):
        with transaction.atomic():
            Branch.objects.select_for_update().get(pk=branch_id)
            schedule = (
                schedules.select_for_update()
                .exclude(last_run=today)
                .filter(pk=key)
                .first()
            )
            if not schedule:
                continue
            user = schedule.created_by
            if user.retailer_id != schedule.retailer_id or not (
                user.role == "superadmin"
                or user.role == "admin"
                and user.branch_id == schedule.branch_id
            ):
                continue
            try:
                check_inventory_write(user)
            except PermissionDenied:
                continue
            generate_orders(
                dict(retailer=schedule.retailer, branch=schedule.branch), user
            )
            schedule.last_run = today
            schedule.save(update_fields=["last_run"])

    bills = Payment.objects.filter(
        due_amount__gt=0,
        branch__is_active=True,
        branch__deleted_at=None,
        retailer__is_active=True,
    ).select_related("branch", "supplier")
    for bill in bills.iterator():
        due = bill.due_date or timezone.localdate(bill.created_at) + timedelta(days=30)
        days = (due - today).days
        if days > 7:
            continue
        title = (
            "Supplier payment overdue"
            if days < 0
            else (
                "Supplier payment due today"
                if days == 0
                else "Supplier payment due soon"
            )
        )
        admins = User.objects.filter(
            Q(role="superadmin") | Q(role="admin", branch=bill.branch),
            retailer_id=bill.retailer_id,
            is_active=True,
            is_deleted=False,
        )
        for admin in admins:
            Notification.objects.get_or_create(
                scope="retailer",
                recipient=admin,
                retailer_id=bill.retailer_id,
                branch=bill.branch,
                notification_type="general",
                title=title,
                message=f"{bill.supplier.name} · {bill.payment_no} · {bill.branch.name} · Due {due}",
                defaults={"priority": "high" if days <= 0 else "normal"},
            )


@shared_task
def send_branch_reports():
    """Send the last complete day or month once per branch."""
    import logging
    from django.db import transaction
    from email_config.services.email_service import send_retailer_email
    from inventory.access import check_inventory_write
    from inventory.models import ReportSchedule
    from inventory.services.trade_insights_service import performance

    today = timezone.localdate()
    yesterday = today - timedelta(days=1)
    month_end = today.replace(day=1) - timedelta(days=1)
    periods = [("daily", yesterday, yesterday),
               ("monthly", month_end.replace(day=1), month_end)]
    schedules = ReportSchedule.objects.filter(
        branch__is_active=True, branch__deleted_at=None, created_by__role="superadmin",
        created_by__is_active=True, created_by__is_deleted=False)
    for frequency, start, end in periods:
        last = "last_" + frequency
        due = schedules.filter(**{frequency: True}).exclude(**{last: end})
        for key in due.values_list("pk", flat=True):
            try:
                with transaction.atomic():
                    schedule = due.select_for_update().filter(pk=key).first()
                    if not schedule or schedule.created_by.retailer_id != schedule.retailer_id:
                        continue
                    check_inventory_write(schedule.created_by)
                    shop = schedule.retailer
                    scope = {"branch": schedule.branch, "retailer": shop}
                    data = performance(scope, start, end, True)
                    subject = f"{schedule.branch.name} · {frequency.title()} report · {start} to {end}"
                    body = [subject, "Dues and stock reflect the current balance."]
                    for name, value in data.items():
                        body.append(f"{name.replace('_', ' ').title()}: {value if value is not None else 'Unavailable'}")
                    if send_retailer_email(shop, subject, "\n".join(body), [shop.email]):
                        setattr(schedule, last, end)
                        schedule.save(update_fields=[last])
            except Exception:
                logging.exception("Could not deliver %s report for schedule %s", frequency, key)
