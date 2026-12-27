from collections import defaultdict
from datetime import timedelta

from django.conf import settings
from django.db.models import Count, Max, Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import LoginLog, Retailer, User
from accounts.permissions import IsPlatformOwner
from backups.models import BackupLog
from branches.models import Branch
from inventory.models import Sales, StockBatch
from masters.models import Product
from reports.models import ScheduledJob
from reports.monitor import recent_requests
from subscriptions.models import RetailerSubscription


def activity(declining_only):
    now = timezone.now()
    cutoff = now - timedelta(days=30)
    logins = LoginLog.objects.filter(status="success").values("retailer_id").annotate(
        latest=Max("login_time"),
        current=Count("pk", filter=Q(login_time__gte=cutoff)),
        previous=Count("pk", filter=Q(login_time__gte=now - timedelta(days=60), login_time__lt=cutoff)),
    ).order_by()
    usage = {row["retailer_id"]: row for row in logins}
    plans = {sub.retailer_id: sub for sub in RetailerSubscription.objects.select_related("plan")}
    rows = []
    for shop in Retailer.objects.filter(is_deleted=False).order_by("name"):
        sub = plans.get(shop.pk)
        entry = usage.get(shop.pk, {})
        current, previous = entry.get("current", 0), entry.get("previous", 0)
        if declining_only and current >= previous:
            continue
        status = sub.status if sub else "No plan"
        if sub and sub.cancelled_at:
            status = "Cancelled"
        elif status == "active" and sub.start_date > timezone.localdate():
            status = "Upcoming"
        elif status == "active" and sub.expiry_date < timezone.localdate():
            status = "Expired"
        rows.append(dict(retailer=shop.name, account="Active" if shop.is_active else "Disabled",
                         plan=sub.plan.name if sub else "—", subscription=status,
                         expiry=sub.expiry_date if sub else None, last_login=entry.get("latest"),
                         previous_logins=previous, current_logins=current,
                         change_pct=round((current - previous) * 100 / previous) if previous else None))
    return rows


def onboarding():
    checks = {
        "Owner": User.objects.filter(role="superadmin", is_active=True, is_deleted=False),
        "Branch": Branch.objects.filter(is_active=True, deleted_at=None),
        "Subscription": RetailerSubscription.objects.filter(status="active", cancelled_at=None, start_date__lte=timezone.localdate(), expiry_date__gte=timezone.localdate()),
        "Product": Product.objects.filter(is_active=True, deleted_at=None),
        "Stock": StockBatch.objects.all(),
        "First sale": Sales.objects.filter(status="COMPLETED", is_deleted=False),
    }
    ready = {label: set(query.order_by().values_list("retailer_id", flat=True).distinct())
             for label, query in checks.items()}
    rows = []
    for shop in Retailer.objects.filter(is_deleted=False).order_by("name"):
        missing = [label for label, ids in ready.items() if shop.pk not in ids]
        rows.append(dict(retailer=shop.name, completed=f"{len(checks)-len(missing)}/{len(checks)}",
                         remaining=", ".join(missing) or "Complete"))
    return rows


def api_times():
    grouped = defaultdict(list)
    for route, elapsed, status in list(recent_requests):
        grouped[route].append((elapsed, status))
    rows = []
    for route, requests in grouped.items():
        times = [ms for ms, _ in requests]
        rows.append(dict(route=route, requests=len(times), average_ms=round(sum(times) / len(times), 1),
                         slowest_ms=max(times), server_errors=sum(code >= 500 for _, code in requests)))
    return sorted(rows, key=lambda row: -row["average_ms"])


def jobs():
    recent = {job.task: job for job in ScheduledJob.objects.all()}
    rows = []
    for label, config in settings.CELERY_BEAT_SCHEDULE.items():
        job = recent.get(config["task"])
        interval = config["schedule"]
        late = job and timezone.now() - job.last_run > timedelta(seconds=interval * 2)
        rows.append(dict(job=label, interval_seconds=interval, last_run=job.last_run if job else None,
                         result=job.state if job else "No run recorded", timing="Late" if late else "On schedule" if job else "Unknown"))
    return rows


class PlatformHealthView(APIView):
    permission_classes = [IsPlatformOwner]

    def get(self, request):
        section = request.query_params.get("section", "retailers")
        if section in ("retailers", "decline"):
            rows = activity(section == "decline")
        elif section == "onboarding":
            rows = onboarding()
        elif section == "api":
            rows = api_times()
        elif section == "jobs":
            rows = jobs()
        elif section == "backups":
            rows = BackupLog.objects.filter(retailer=None).order_by("-created_at").values(
                "created_at", "backup_type", "backup_scope", "status", "file_size"
            )[:30]
        else:
            raise ValidationError("Unknown platform report.")
        return Response({"rows": rows})
