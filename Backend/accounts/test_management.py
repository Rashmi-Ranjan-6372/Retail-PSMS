from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import Retailer, User, UserSession, LoginLog
from branches.models import Branch
from subscriptions.models import RetailerSubscription, SubscriptionPlan


class UserManagementTests(TestCase):
    def setUp(self):
        self.shop = Retailer.objects.create(name="Shop", email="shop@example.org")
        other = Retailer.objects.create(name="Other", email="other@example.org")
        self.foreign = Branch.objects.create(retailer=other, name="Other")
        self.main = Branch.objects.create(retailer=self.shop, name="Main")
        self.owner = User.objects.create(username="owner", role="superadmin",
                                         retailer=self.shop, branch=self.main)
        plan = SubscriptionPlan.objects.create(name="Starter", plan_type="starter", max_users=5)
        today = timezone.localdate()
        RetailerSubscription.objects.create(
            retailer=self.shop, plan=plan, billing_cycle="monthly", status="active",
            start_date=today, expiry_date=today + timedelta(days=30),
        )
        self.api = APIClient()
        self.api.force_authenticate(self.owner)

    def test_create_and_edit(self):
        payload = dict(username="worker", email="worker@example.org", password="Strong-Example234",
                       role="cashier", branch=self.main.pk)
        url = "/auth/create-staff/"
        for changes in [{"role": "superadmin"}, {"branch": self.foreign.pk}]:
            self.assertEqual(self.api.post(url, payload | changes).status_code, 400)
        result = self.api.post(url, payload)
        self.assertEqual(result.status_code, 201, result.content)
        pk = result.data["data"]["id"]
        self.assertEqual(self.api.get("/auth/users/filter/").data["data"][0]["branch_name"], "Main")
        url = f"/auth/users/{pk}/"
        for changes in [{"role": "superadmin"}, {"branch": self.foreign.pk}]:
            self.assertEqual(self.api.patch(url, changes).status_code, 400)
        self.assertEqual(self.api.patch(url, {"role": "pharmacist"}).status_code, 200)
        self.assertEqual(User.objects.get(pk=pk).role, "pharmacist")
        self.assertEqual(self.api.patch(f"/auth/users/{self.owner.pk}/", {"role": "staff"}).status_code, 404)
        self.assertEqual(self.api.get("/auth/users/audit-logs/").data["count"], 2)

    def test_sessions(self):
        worker = User.objects.create(username="worker", retailer=self.shop, branch=self.main)
        other = User.objects.create(username="elsewhere", retailer=self.foreign.retailer)
        for user in (worker, other):
            UserSession.objects.create(user=user, retailer=user.retailer, refresh_token="hidden")
            LoginLog.objects.create(user=user, retailer=user.retailer)
        for section in ("sessions", "login-logs"):
            result = self.api.get(f"/auth/users/{section}/")
            self.assertEqual(result.data["count"], 1)
            self.assertNotContains(result, "hidden")
        self.assertEqual(self.api.post(f"/auth/users/{other.pk}/end-sessions/").status_code, 404)
        self.assertEqual(self.api.post(f"/auth/users/{worker.pk}/end-sessions/").status_code, 200)
        self.assertFalse(worker.sessions.get().is_active)
        self.assertTrue(other.sessions.get().is_active)
        self.api.force_authenticate(worker)
        self.assertEqual(self.api.get("/auth/users/sessions/").status_code, 403)

    def test_status_and_failed_login(self):
        worker = User.objects.create_user(username="worker", password="Example-Pass1234",
                                          retailer=self.shop, branch=self.main)
        APIClient().post("/auth/login/", {"username": "worker", "password": "incorrect"})
        logs = self.api.get("/auth/users/login-logs/?status=failed&search=worker")
        self.assertEqual(logs.data["count"], 1)
        self.assertEqual(logs.data["data"][0]["branch_name"], "Main")
        for action, active in (("deactivate", False), ("reactivate", True)):
            response = self.api.patch(f"/auth/user/{action}/{worker.pk}/")
            self.assertEqual(response.status_code, 200)
            worker.refresh_from_db()
            self.assertEqual(worker.is_active, active)
