from types import SimpleNamespace
from unittest.mock import patch

from django.core.cache import cache
from django.test import SimpleTestCase, override_settings
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.test import APIRequestFactory, force_authenticate
from rest_framework.views import APIView

from reports.dashboard_cache import invalidate_dashboard
from reports.views.views import DashboardView


class Ping(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({})


class ScopedPing(Ping):
    throttle_scope = "test_scope"


@override_settings(
    CACHES={
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "test-scaling",
        }
    },
    DASHBOARD_CACHE_SECONDS=10,
)
class ScalingTests(SimpleTestCase):
    def setUp(self):
        cache.clear()
        self.factory = APIRequestFactory()
        self.user = SimpleNamespace(
            pk=44,
            is_authenticated=True,
            role="admin",
            retailer_id=5,
            is_active=True,
            retailer=SimpleNamespace(pk=5, id=5),
            is_superuser=False,
            branch=SimpleNamespace(
                pk=2, id=2, retailer_id=5, is_active=True, deleted_at=None
            ),
        )

    @patch.dict(
        "rest_framework.throttling.SimpleRateThrottle.THROTTLE_RATES",
        {"anon": "1/min", "user": "1/min"},
    )
    def test_throttle_isolates_users_and_anonymous_ips(self):
        def ping(user=None, ip="192.0.2.1"):
            request = self.factory.get("/", REMOTE_ADDR=ip)
            if user:
                force_authenticate(request, user)
            return Ping.as_view()(request).status_code

        self.assertEqual([ping(), ping(), ping(ip="192.0.2.2")], [200, 429, 200])
        self.assertEqual([ping(self.user), ping(self.user)], [200, 429])
        self.user.pk += 1
        self.assertEqual(ping(self.user), 200)

    @patch.dict(
        "rest_framework.throttling.ScopedRateThrottle.THROTTLE_RATES",
        {"test_scope": "1/min"},
    )
    def test_scoped_throttle_limits_only_the_scoped_endpoint(self):
        def ping(view, ip="192.0.2.1"):
            request = self.factory.get("/", REMOTE_ADDR=ip)
            return view.as_view()(request).status_code

        self.assertEqual(
            [ping(ScopedPing), ping(ScopedPing), ping(ScopedPing, "192.0.2.2")],
            [200, 429, 200],
        )
        self.assertEqual(ping(Ping), 200)

    @patch.object(DashboardView, "report_response", return_value=Response({}))
    @patch.object(DashboardView, "audit_report")
    @patch(
        "reports.views.views.DashboardService.get_dashboard", return_value={"total": 1}
    )
    def test_dashboard_cache_scope_and_invalidation(self, dashboard, audit, response):
        def read():
            request = self.factory.get("/reports/dashboard/")
            force_authenticate(request, self.user)
            DashboardView.as_view()(request)

        read()
        read()
        self.assertEqual(dashboard.call_count, 1)
        self.assertEqual(audit.call_count, 2)
        self.user.branch.pk += 1
        read()
        self.assertEqual(dashboard.call_count, 2)
        write = SimpleNamespace(method="POST", user=self.user)
        invalidate_dashboard(lambda request: Response({}))(write)
        read()
        self.assertEqual(dashboard.call_count, 3)
