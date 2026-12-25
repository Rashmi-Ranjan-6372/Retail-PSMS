from uuid import uuid4

from django.conf import settings
from django.core.cache import cache
from django.utils import timezone


def dashboard_key(user, retailer, branch):
    generation = cache.get(f"dashboard-generation:{retailer.pk}", "initial")
    return (f"dashboard:v1:{retailer.pk}:{branch.pk if branch else 'all'}:"
            f"{user.pk}:{user.role}:{timezone.localdate()}:{generation}")


def invalidate_dashboard(get_response):
    def middleware(request):
        response = get_response(request)
        if (request.method in {"POST", "PUT", "PATCH", "DELETE"}
                and 200 <= response.status_code < 300 and settings.DASHBOARD_CACHE_SECONDS > 0):
            retailer = getattr(request.user, "retailer_id", None)
            if retailer:
                cache.set(f"dashboard-generation:{retailer}", uuid4().hex,
                          settings.DASHBOARD_CACHE_SECONDS * 2)
        return response
    return middleware
