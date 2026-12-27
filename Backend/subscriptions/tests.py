from datetime import timedelta
from unittest.mock import patch

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework.exceptions import PermissionDenied

from accounts.models import Retailer, User
from .models import RetailerSubscription, SubscriptionPlan, PaymentHistory
from .utils import check_subscription_write_access
from .tasks import update_subscription_pauses


class PauseTests(TestCase):
    url = "/subscriptions/pauses/"

    def setUp(self):
        self.today = timezone.localdate()
        self.end = self.today + timedelta(days=10)
        self.shop = Retailer.objects.create(name="Shop", email="shop@example.test")
        self.plan = SubscriptionPlan.objects.create(name="Basic", plan_type="starter", monthly_price=100)
        self.sub = RetailerSubscription.objects.create(retailer=self.shop, plan=self.plan,
            billing_cycle="monthly", start_date=self.today, expiry_date=self.end)
        self.owner = User.objects.create(username="owner", retailer=self.shop, role="superadmin")
        self.admin = User.objects.create(username="admin", retailer=self.shop, role="admin")
        self.platform = User.objects.create(username="platform", is_superuser=True, is_staff=True)
        self.api = APIClient()

    def post(self, user, action="request", code=200, **values):
        self.api.force_authenticate(user)
        if action == "request":
            values = {"days": 4, "reason": "Renovations", "start": str(self.today), **values}
        elif action != "renew":
            values.setdefault("pause", self.sub.pauses.first().pk)
        response = self.api.post(self.url, {"subscription": self.sub.pk, "action": action, **values}, format="json")
        self.assertEqual(response.status_code, code, response.data)
        self.sub.refresh_from_db()
        return response.data

    def test_review_alerts_follow_the_current_reviewer(self):
        self.post(self.admin)
        self.api.force_authenticate(self.owner)
        alert = self.api.get("/notifications/").data["data"][0]
        self.assertEqual(alert["subscription"], self.sub.pk)
        self.assertEqual(alert["pause"], self.sub.pauses.first().pk)
        self.post(self.owner, "approve")
        self.assertTrue(self.owner.notifications.get(pk=alert["id"]).resolved)
        self.api.force_authenticate(self.platform)
        self.assertEqual(self.api.get("/notifications/unread-count/").data["data"]["pending"], 1)
        self.post(self.platform, "reject", reason="Different dates needed")
        self.assertEqual(self.api.get("/notifications/unread-count/").data["data"]["pending"], 0)

    def test_two_approvals_and_early_resume(self):
        self.post(self.admin)
        self.post(self.platform, "approve", 403)
        self.post(self.owner, "approve")
        self.post(self.owner, code=400)
        self.post(self.platform, "approve")
        self.assertEqual(self.sub.status, "paused")
        with self.assertRaises(PermissionDenied):
            check_subscription_write_access(self.shop)
        self.post(self.admin, "resume", 403)
        with patch("django.utils.timezone.localdate", return_value=self.today + timedelta(days=2)):
            info = self.post(self.owner, "resume")["summary"]
            self.assertEqual(info["attempts"], 1)
            self.assertEqual(info["used"], 2)
            self.assertEqual(self.sub.expiry_date, self.end + timedelta(days=2))
            self.post(self.owner, "resume", 400)
            self.post(self.owner, code=400, start=str(self.today + timedelta(days=10)))

    def test_limits_and_rejection(self):
        for days in [1, 8]:
            self.post(self.owner, days=days, code=400)
        self.post(self.owner, exception=True, code=403)
        self.post(self.owner)
        self.post(self.platform, "reject", reason="Try later")
        self.post(self.owner)
        result = self.post(self.owner, "cancel")
        self.assertEqual(result["summary"]["attempts"], 0)

    def test_schedule_and_late_worker(self):
        self.post(self.owner, start=str(self.today + timedelta(days=1)))
        self.post(self.platform, "approve")
        self.assertEqual(self.sub.status, "active")
        with patch("django.utils.timezone.localdate", return_value=self.today + timedelta(days=1)):
            with self.assertRaises(PermissionDenied):
                check_subscription_write_access(self.shop)
        with patch("django.utils.timezone.localdate", return_value=self.today + timedelta(days=8)):
            update_subscription_pauses()
            update_subscription_pauses()
            self.sub.refresh_from_db()
            self.assertEqual(self.sub.status, "active")
            self.assertEqual(self.sub.expiry_date, self.end + timedelta(days=4))

    def test_policy_cooldown_and_total(self):
        policy = self.plan.pause_policy
        policy["monthly"].update(approval=False, cooldown=2, attempts=5, days=5, maximum=5)
        self.plan.save()
        self.post(self.owner)
        with patch("django.utils.timezone.localdate", return_value=self.today + timedelta(days=2)):
            self.post(self.owner, "resume")
            self.post(self.owner, code=400, start=str(self.today + timedelta(days=3)), days=2)
            self.post(self.owner, code=400, start=str(self.today + timedelta(days=4)), days=4)
            self.post(self.owner, start=str(self.today + timedelta(days=4)), days=3)

    def test_paid_renewal_only_once(self):
        self.post(self.platform)
        self.post(self.owner, "resume")
        payment = PaymentHistory.objects.create(subscription=self.sub, retailer=self.shop, amount=100)
        self.post(self.platform, "renew", 400, payment=payment.pk)
        payment.payment_status = "success"
        payment.save()
        self.post(self.owner, "renew", 403, payment=payment.pk)
        result = self.post(self.platform, "renew", payment=payment.pk)
        self.assertEqual(result["summary"]["attempts"], 0)
        self.post(self.platform, "renew", 400, payment=payment.pk)
        self.assertGreater(self.sub.expiry_date, self.end)

    def test_api_blocks_business_writes_but_permits_support(self):
        self.post(self.platform)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION="Bearer " + str(RefreshToken.for_user(self.owner).access_token))
        self.assertEqual(client.post("/inventory/sales/", {}).status_code, 403)
        self.assertEqual(client.get("/inventory/sales/").status_code, 200)
        self.assertEqual(client.get(self.url).status_code, 200)
        self.assertEqual(client.post("/supports/tickets/create/", {"subject":"Help", "description":"Resume"}).status_code, 201)

    def test_policy_and_retailer_boundaries(self):
        self.api.force_authenticate(self.platform)
        policy = self.plan.pause_policy
        policy["monthly"]["attempts"] = 2
        policy["yearly"]["days"] = 40
        response = self.api.patch(f"/subscriptions/plans/{self.plan.pk}/", {"pause_policy": policy}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.plan.refresh_from_db()
        self.assertEqual(self.plan.pause_policy, policy)
        self.post(self.owner, code=403, exception=True)
        self.post(self.owner, code=400, start="9999-12-31")
        other = Retailer.objects.create(name="Other", email="other@example.test")
        outsider = User.objects.create(username="other", retailer=other, role="superadmin")
        self.post(outsider, code=404)
