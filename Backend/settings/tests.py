from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import Retailer, User
from branches.models import Branch
from settings.models import SettingsSchedule, SettingsSnapshot
from settings.tasks import run_settings_backups
from subscriptions.models import RetailerSubscription, SubscriptionPlan


class RetailerSettingsTests(TestCase):
    def setUp(self):
        self.shop = Retailer.objects.create(name="Shop", email="shop@example.org")
        other = Retailer.objects.create(name="Other", email="other@example.org")
        self.foreign = Branch.objects.create(retailer=other, name="Other")
        self.main = Branch.objects.create(retailer=self.shop, name="Main")
        self.owner = User.objects.create(username="owner", role="superadmin",
                                         retailer=self.shop, branch=self.main)
        plan = SubscriptionPlan.objects.create(name="Starter", plan_type="starter", max_branches=2)
        today = timezone.localdate()
        RetailerSubscription.objects.create(
            retailer=self.shop, plan=plan, billing_cycle="monthly", status="active",
            start_date=today, expiry_date=today + timedelta(days=30),
        )
        self.api = APIClient()
        self.api.force_authenticate(self.owner)

    def test_defaults_partial_saves_and_permissions(self):
        url = "/settings/general-settings/"
        self.assertEqual(self.api.get(url).data["data"]["currency"], "INR")
        for invalid in ({"low_stock_limit": -1}, {"timezone": "invalid"}, {"currency": "1"}):
            self.assertEqual(self.api.post(url, invalid, format="json").status_code, 400)
        self.api.post(url, {"enable_gst": False, "retailer": self.foreign.retailer_id}, format="json")
        response = self.api.post(url, {"timezone": "UTC"}, format="json")
        self.assertEqual(response.data["data"]["retailer"], self.shop.pk)
        self.assertFalse(response.data["data"]["enable_gst"])
        self.assertEqual(self.api.get("/auth/retailer-branding/").data["timezone"], "UTC")
        self.owner.role = "admin"
        self.assertEqual(self.api.post(url, {}).status_code, 403)
        self.assertEqual(self.api.get("/settings/backups/").status_code, 403)

    def test_restore_is_scoped_and_reversible(self):
        url = "/settings/backups/"
        pk = self.api.post(url).data["id"]
        self.api.post("/settings/general-settings/", {"currency": "usd"})
        other = SettingsSnapshot.objects.create(retailer=self.foreign.retailer, values={}, source="Manual")
        self.assertEqual(self.api.post(f"{url}{other.pk}/restore/").status_code, 404)
        self.assertEqual(self.api.post(f"{url}{pk}/restore/").data["data"]["currency"], "INR")
        rows = self.api.get(url).data["data"]
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]["values"]["currency"], "USD")

    def test_schedule(self):
        url = "/settings/backups/schedule/"
        self.assertEqual(self.api.put(url, {"frequency": "daily"}).status_code, 200)
        SettingsSchedule.objects.update(next_run=timezone.now())
        run_settings_backups()
        run_settings_backups()
        self.assertEqual(SettingsSnapshot.objects.get().source, "Scheduled")
        self.assertIsNone(self.api.put(url, {"frequency": "off"}).data["next_run"])
