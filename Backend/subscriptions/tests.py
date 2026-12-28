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
        self.plan = SubscriptionPlan.objects.create(
            name="Basic", plan_type="starter", monthly_price=100
        )
        self.sub = RetailerSubscription.objects.create(
            retailer=self.shop,
            plan=self.plan,
            billing_cycle="monthly",
            start_date=self.today,
            expiry_date=self.end,
        )
        self.owner = User.objects.create(
            username="owner", retailer=self.shop, role="superadmin"
        )
        self.admin = User.objects.create(
            username="admin", retailer=self.shop, role="admin"
        )
        self.platform = User.objects.create(
            username="platform", is_superuser=True, is_staff=True
        )
        self.api = APIClient()

    def post(self, user, action="request", code=200, **values):
        self.api.force_authenticate(user)
        if action == "request":
            values = {
                "days": 4,
                "reason": "Renovations",
                "start": str(self.today),
                **values,
            }
        elif action not in ("renew", "manual_renew"):
            values.setdefault("pause", self.sub.pauses.first().pk)
        response = self.api.post(
            self.url,
            {"subscription": self.sub.pk, "action": action, **values},
            format="json",
        )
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
        self.assertEqual(
            self.api.get("/notifications/unread-count/").data["data"]["pending"], 1
        )
        self.post(self.platform, "reject", reason="Different dates needed")
        self.assertEqual(
            self.api.get("/notifications/unread-count/").data["data"]["pending"], 0
        )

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
        with patch(
            "django.utils.timezone.localdate",
            return_value=self.today + timedelta(days=2),
        ):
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
        with patch(
            "django.utils.timezone.localdate",
            return_value=self.today + timedelta(days=1),
        ):
            with self.assertRaises(PermissionDenied):
                check_subscription_write_access(self.shop)
        with patch(
            "django.utils.timezone.localdate",
            return_value=self.today + timedelta(days=8),
        ):
            update_subscription_pauses()
            update_subscription_pauses()
            self.sub.refresh_from_db()
            self.assertEqual(self.sub.status, "active")
            self.assertEqual(self.sub.expiry_date, self.end + timedelta(days=4))

    def test_policy_cooldown_and_total(self):
        policy = self.plan.pause_policy
        policy["monthly"].update(
            approval=False, cooldown=2, attempts=5, days=5, maximum=5
        )
        self.plan.save()
        self.post(self.owner)
        with patch(
            "django.utils.timezone.localdate",
            return_value=self.today + timedelta(days=2),
        ):
            self.post(self.owner, "resume")
            self.post(
                self.owner, code=400, start=str(self.today + timedelta(days=3)), days=2
            )
            self.post(
                self.owner, code=400, start=str(self.today + timedelta(days=4)), days=4
            )
            self.post(self.owner, start=str(self.today + timedelta(days=4)), days=3)

    def test_manual_renewal_is_owner_only_and_cannot_repeat(self):
        from dateutil.relativedelta import relativedelta
        from accounts.models import AuditLog

        self.plan.quarterly_price = 270
        self.plan.save()
        data = {"billing_cycle": "quarterly", "expected_expiry": str(self.end)}
        self.post(self.owner, "manual_renew", 403, **data)
        self.api.force_authenticate(self.platform)
        response = self.api.get(self.url, {"subscription": self.sub.pk})
        options = response.json()["summary"]["renewals"]
        self.assertEqual(
            [item["cycle"] for item in options], ["monthly", "quarterly", "yearly"]
        )
        self.post(self.platform, "manual_renew", **data)
        expected = (
            self.end + timedelta(days=1) + relativedelta(months=3) - timedelta(days=1)
        )
        self.assertEqual(self.sub.expiry_date, expected)
        self.assertEqual(options[1]["expiry"], str(expected))
        self.assertEqual(self.sub.amount, 270)
        self.assertFalse(self.sub.auto_renew)
        self.post(self.platform, "manual_renew", 400, **data)
        self.assertFalse(PaymentHistory.objects.exists())
        self.assertTrue(
            AuditLog.objects.filter(
                user=self.platform, description__startswith="Manual renewal"
            ).exists()
        )

    def test_manual_renewal_expired_and_suspended(self):
        from dateutil.relativedelta import relativedelta

        self.sub.start_date = self.today - timedelta(days=45)
        self.sub.expiry_date = self.today - timedelta(days=10)
        self.sub.status = "suspended"
        self.sub.save()
        data = {"billing_cycle": "yearly", "expected_expiry": str(self.sub.expiry_date)}
        self.post(self.platform, "manual_renew", 400, **data)
        self.sub.status = "expired"
        self.sub.save()
        self.post(self.platform, "manual_renew", **data)
        self.assertEqual(
            self.sub.expiry_date,
            self.today + relativedelta(years=1) - timedelta(days=1),
        )
        self.assertEqual(self.sub.status, "active")

    def test_paid_renewal_only_once(self):
        self.post(self.platform)
        self.post(self.owner, "resume")
        payment = PaymentHistory.objects.create(
            subscription=self.sub, retailer=self.shop, amount=100
        )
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
        client.credentials(
            HTTP_AUTHORIZATION="Bearer "
            + str(RefreshToken.for_user(self.owner).access_token)
        )
        self.assertEqual(client.post("/inventory/sales/", {}).status_code, 403)
        self.assertEqual(client.get("/inventory/sales/").status_code, 200)
        self.assertEqual(client.get(self.url).status_code, 200)
        self.assertEqual(
            client.post(
                "/supports/tickets/create/",
                {"subject": "Help", "description": "Resume"},
            ).status_code,
            201,
        )

    def test_policy_and_retailer_boundaries(self):
        self.api.force_authenticate(self.platform)
        policy = self.plan.pause_policy
        policy["monthly"]["attempts"] = 2
        policy["yearly"]["days"] = 40
        response = self.api.patch(
            f"/subscriptions/plans/{self.plan.pk}/",
            {"pause_policy": policy},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.plan.refresh_from_db()
        self.assertEqual(self.plan.pause_policy, policy)
        self.post(self.owner, code=403, exception=True)
        self.post(self.owner, code=400, start="9999-12-31")
        other = Retailer.objects.create(name="Other", email="other@example.test")
        outsider = User.objects.create(
            username="other", retailer=other, role="superadmin"
        )
        self.post(outsider, code=404)


class PlanPriceTests(TestCase):
    def test_prices_are_independent(self):
        client = APIClient()
        client.force_authenticate(
            User.objects.create(
                username="plan-owner",
                role="platform_owner",
                is_superuser=True,
            )
        )
        prices = {
            "monthly_price": "500.00",
            "quarterly_price": "1350.50",
            "yearly_price": "4800.00",
        }
        response = client.post(
            "/subscriptions/plans/",
            {
                "name": "Starter plan",
                "plan_type": "starter",
                **prices,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        url = f"/subscriptions/plans/{response.data['data']['id']}/"
        self.assertEqual(
            client.patch(url, {"quarterly_price": "-1.00"}, format="json").status_code,
            400,
        )
        response = client.patch(url, {"quarterly_price": "1400.75"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        prices["quarterly_price"] = "1400.75"
        saved = client.get(url).data["data"]
        for key, expected in prices.items():
            self.assertEqual(str(saved[key]), expected)
