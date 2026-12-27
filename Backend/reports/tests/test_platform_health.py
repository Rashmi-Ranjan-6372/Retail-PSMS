from datetime import timedelta
from types import SimpleNamespace

from django.test import TestCase
from django.utils import timezone

from accounts.models import LoginLog, Retailer, User
from reports.monitor import record_job
from reports.views.platform_health import activity, onboarding, jobs


class HealthTests(TestCase):
    def test_usage_counts_and_setup(self):
        shop = Retailer.objects.create(name="Test", email="shop@example.org")
        owner = User.objects.create(username="owner", role="superadmin", retailer=shop)
        first = LoginLog.objects.create(user=owner, retailer=shop)
        LoginLog.objects.filter(pk=first.pk).update(login_time=timezone.now() - timedelta(days=31))
        LoginLog.objects.create(user=owner, retailer=shop, status="failed")
        self.assertEqual(activity(True)[0]["change_pct"], -100)
        self.assertEqual(onboarding()[0]["completed"], "1/6")
        LoginLog.objects.create(user=owner, retailer=shop)
        self.assertFalse(activity(True))

    def test_worker_result(self):
        record_job(SimpleNamespace(name="inventory.tasks.daily_branch_checks"), "SUCCESS")
        self.assertEqual([row["result"] for row in jobs() if row["last_run"]], ["SUCCESS"])
