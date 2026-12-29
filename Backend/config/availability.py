from django.conf import settings
from django.db import DatabaseError, connection
from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_safe


def unavailable(code):
    response = JsonResponse({"code": code}, status=503)
    response["Cache-Control"] = "no-store"
    response["Retry-After"] = "60"
    return response


def maintenance(get_response):
    def middleware(request):
        if settings.MAINTENANCE_MODE:
            return unavailable("maintenance")
        return get_response(request)

    return middleware


@never_cache
@require_safe
def health(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except DatabaseError:
        return unavailable("unavailable")
    return JsonResponse({"status": "ok"})
