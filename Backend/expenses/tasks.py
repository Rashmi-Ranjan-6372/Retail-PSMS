from calendar import monthrange
from datetime import timedelta
import logging

from celery import shared_task
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from .models import RecurringExpense
from .services import approve_expense, check_expense_write, create_expense

logger = logging.getLogger(__name__)


def following_date(schedule):
    current = schedule.next_run_date
    if schedule.frequency == "weekly":
        return current + timedelta(days=7)
    step = {"monthly": 1, "quarterly": 3, "yearly": 12}[schedule.frequency]
    year, month = divmod(current.month - 1 + step, 12)
    year += current.year
    month += 1
    return current.replace(year=year, month=month,
                           day=min(schedule.start_date.day, monthrange(year, month)[1]))


@transaction.atomic
def generate_due(pk):
    schedule = RecurringExpense.objects.select_for_update().get(pk=pk, scope="retailer")
    user = schedule.created_by
    if not schedule.is_active or not user or user.retailer_id != schedule.retailer_id or user.role != "superadmin":
        return
    check_expense_write(user)
    if not schedule.category.is_active or not schedule.branch or not schedule.branch.is_active or schedule.branch.deleted_at:
        return
    today = timezone.localdate()
    for _ in range(12):
        day = schedule.next_run_date
        if day > today or not schedule.is_active:
            break
        if schedule.end_date and day > schedule.end_date:
            schedule.is_active = False
            break
        expense = create_expense(user=user, validated_data=dict(
            branch=schedule.branch, category=schedule.category, title=schedule.title,
            amount=schedule.amount, tax_amount=schedule.tax_amount, expense_date=day,
            description=schedule.description, expense_number=f"REC-{pk}-{day.isoformat()}",
        ))
        approve_expense(user=user, expense_id=expense.pk)
        schedule.last_generated_date = day
        schedule.next_run_date = following_date(schedule)
        if schedule.end_date and schedule.next_run_date > schedule.end_date:
            schedule.is_active = False
    schedule.save(update_fields=["is_active", "last_generated_date", "next_run_date", "updated_at"])


@shared_task
def generate_recurring_expenses():
    due = RecurringExpense.objects.filter(scope="retailer", is_active=True, next_run_date__lte=timezone.localdate())
    for pk in due.values_list("pk", flat=True):
        try:
            generate_due(pk)
        except PermissionDenied:
            continue
        except Exception:
            logger.exception("Recurring expense %s could not be generated", pk)
