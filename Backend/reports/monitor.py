"""Small rolling sample per web worker. Never store query strings or request bodies."""
from collections import deque
from time import perf_counter

from celery.signals import task_postrun
from django.conf import settings

from .models import ScheduledJob

recent_requests = deque(maxlen=500)


class RequestTiming:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        start = perf_counter()
        response = self.get_response(request)
        route = getattr(request.resolver_match, "route", None)
        if route and not route.startswith(("admin/", "static/", "media/")):
            elapsed = round((perf_counter() - start) * 1000, 1)
            recent_requests.append((route, elapsed, response.status_code))
        return response


@task_postrun.connect
def record_job(sender, state, **kwargs):
    if any(job["task"] == sender.name for job in settings.CELERY_BEAT_SCHEDULE.values()):
        ScheduledJob.objects.update_or_create(task=sender.name, defaults={"state": state or "UNKNOWN"})
