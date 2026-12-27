from datetime import date, timedelta
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import Retailer, User
from branches.models import Branch
from subscriptions.models import SubscriptionPlan, RetailerSubscription
from .models import Expense, ExpenseAttachment, ExpensePayment, RecurringExpense
from .tasks import following_date, generate_recurring_expenses


class ExpenseTests(TestCase):
    def setUp(self):
        shop = Retailer.objects.create(name="Retail", owner_name="Owner", mobile="9876543210", email="test@example.org")
        self.branch = Branch.objects.create(retailer=shop, name="Main", phone="9876543211", address="A")
        self.owner = User.objects.create(username="owner", role="superadmin", retailer=shop)
        self.manager = User.objects.create(username="manager", role="admin", retailer=shop, branch=self.branch)
        self.client = APIClient()
        self.client.force_authenticate(self.owner)
        plan = SubscriptionPlan.objects.create(name="Trial", plan_type="trial")
        self.today = timezone.localdate()
        self.sub = RetailerSubscription.objects.create(retailer=shop, plan=plan, start_date=self.today,
                                                        expiry_date=self.today + timedelta(days=30))
        category = self.client.post("/expenses/categories/", {"name": "Rent"}, format="json")
        self.assertEqual(category.status_code, 201, category.data)
        self.body = dict(category=category.data["data"]["id"], branch=self.branch.id, title="Monthly rent",
                         amount="300.00", expense_date=self.today.isoformat())

    def test_draft_without_creator_can_be_approved_or_cancelled(self):
        for action, expected in [("approve", "approved"), ("cancel", "cancelled")]:
            with self.subTest(action=action):
                expense = Expense.objects.create(
                    retailer=self.owner.retailer, branch=self.branch, scope="retailer",
                    category_id=self.body["category"], expense_number=f"OLD-{action}",
                    title="Rent", amount=300, expense_date=self.today, status="draft",
                )
                response = self.client.post(f"/expenses/{expense.pk}/{action}/",
                                            {"cancellation_reason": "Duplicate"} if action == "cancel" else {})
                self.assertEqual(response.status_code, 200, response.data)
                expense.refresh_from_db()
                self.assertEqual(expense.status, expected)
                self.assertIsNone(expense.created_by_id)

    def test_branch_requests_and_owner_review(self):
        second = Branch.objects.create(retailer=self.owner.retailer, name="Second")
        admin = User.objects.create(username="other-admin", role="admin",
                                    branch=second, retailer=self.owner.retailer)
        other = Retailer.objects.create(name="Other", email="other@example.org", mobile="9876543219")
        outsider = User.objects.create(username="outside", role="superadmin", retailer=other)
        self.client.force_authenticate(admin)
        self.assertEqual(self.client.post("/expenses/", self.body).status_code, 400)
        body = {key: value for key, value in self.body.items() if key != "branch"}
        for _ in range(2):
            response = self.client.post("/expenses/", dict(body, status="approved"))
            self.assertEqual(response.status_code, 201, response.data)
            row = response.data["data"]
            self.assertEqual(row["branch"], second.pk)
            self.assertEqual(row["status"], "pending_approval")
            self.assertEqual(row["available_actions"], [])
        url = f"/expenses/{row['id']}/"
        self.assertEqual(self.client.post(url + "approve/").status_code, 403)
        self.assertEqual(self.client.post(url + "cancel/", {"cancellation_reason": "Duplicate"}).status_code, 403)
        self.assertFalse(admin.notifications.exists())
        self.assertFalse(outsider.notifications.exists())
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.client.get("/expenses/").data["data"], [])
        self.assertEqual(self.client.post(url + "approve/").status_code, 403)
        self.client.force_authenticate(self.owner)
        alerts = self.client.get("/notifications/").data["data"]
        self.assertEqual(len(alerts), 2)
        self.assertEqual(alerts[0]["notification_type"], "expense_request")
        self.assertEqual(alerts[0]["expense"], row["id"])
        self.assertIn("Second", alerts[0]["message"])
        queue = "/expenses/?status=pending_approval"
        rows = self.client.get(queue).data["data"]
        self.assertEqual(len(rows), 2)
        self.assertEqual(self.client.post(f"/expenses/{rows[0]['id']}/approve/").status_code, 200)
        self.assertEqual(self.client.post(f"/expenses/{rows[1]['id']}/cancel/",
                                          {"cancellation_reason": "Duplicate"}).status_code, 200)
        self.assertEqual(self.client.get(queue).data["data"], [])
        self.assertEqual(self.client.get("/notifications/unread-count/").data["data"]["resolved"], 2)

    def test_month_end(self):
        schedule = RecurringExpense(frequency="monthly", start_date=date(2026, 1, 31), next_run_date=date(2026, 1, 31))
        schedule.next_run_date = following_date(schedule)
        self.assertEqual(schedule.next_run_date, date(2026, 2, 28))
        self.assertEqual(following_date(schedule), date(2026, 3, 31))

    def test_cross_retailer_branch(self):
        other = Retailer.objects.create(name="Other", owner_name="Owner", mobile="9876543212", email="other@example.org")
        branch = Branch.objects.create(retailer=other, name="Other", phone="9876543213", address="B")
        response = self.client.post("/expenses/", dict(self.body, branch=branch.pk))
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Expense.objects.exists())

    def test_cancelled_expense_stays_cancelled(self):
        response = self.client.post("/expenses/", self.body)
        expense = response.data["data"]
        self.assertEqual(expense["available_actions"], ["pay", "cancel"])
        url = f"/expenses/{expense['id']}/"
        cancelled = self.client.post(url + "cancel/", {"cancellation_reason": "Duplicate"})
        self.assertEqual(cancelled.data["data"]["status"], "cancelled")
        self.assertEqual(cancelled.data["data"]["available_actions"], [])
        self.assertEqual(self.client.post(url + "pay/", {"payment_method": "upi"}).status_code, 400)
        self.assertEqual(self.client.post(url + "approve/").status_code, 400)
        self.assertFalse(ExpensePayment.objects.exists())

    def test_direct_payment(self):
        response = self.client.post("/expenses/", dict(self.body, payment_method="card"))
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["data"]["status"], "paid")
        self.assertEqual(response.data["data"]["available_actions"], [])
        url = f"/expenses/{response.data['data']['id']}/cancel/"
        self.assertEqual(self.client.post(url, {"cancellation_reason": "Duplicate"}).status_code, 400)
        self.assertEqual(ExpensePayment.objects.get().amount, 300)
        self.assertEqual(self.client.get("/expenses/").json()["data"][0]["paid_amount"], "300.00")
        self.assertEqual(Expense.objects.get().approved_by, self.owner)

    def test_payment_profit(self):
        self.client.force_authenticate(self.manager)
        response = self.client.post("/expenses/", self.body)
        self.assertEqual(response.status_code, 201, response.data)
        url = f"/expenses/{response.data['data']['id']}/"
        self.client.force_authenticate(self.owner)
        def dashboard():
            return self.client.get("/reports/dashboard/", {"branch": self.branch.pk}).json()["data"]
        self.assertEqual(dashboard()["expenses_today"], "0.00")
        self.assertEqual(self.client.post(url + "approve/").status_code, 200)
        self.assertEqual(dashboard()["net_profit_today"], "-300.00")
        paid = self.client.post(url + "pay/", {"payment_method": "upi"})
        self.assertEqual(paid.status_code, 200, paid.data)
        self.assertEqual(paid.data["data"]["remaining_amount"], "0.00")
        self.assertEqual(self.client.post(url + "pay/", {"payment_method": "cash"}).status_code, 400)
        self.assertEqual(ExpensePayment.objects.count(), 1)
        self.assertEqual(dashboard()["expenses_today"], "300.00")
        self.assertEqual(self.client.get("/reports/profit-loss/").json()["data"]["overall"]["profit"], "-300.00")

    def test_recurring(self):
        response = self.client.post("/expenses/recurring/", dict(self.body, frequency="monthly",
                                                               start_date=self.today.isoformat()), format="json")
        self.assertEqual(response.status_code, 201, response.data)
        generate_recurring_expenses()
        self.assertEqual(Expense.objects.count(), 1)
        self.assertEqual(Expense.objects.get().status, "approved")
        self.assertGreater(RecurringExpense.objects.get().next_run_date, self.today)
        stop = self.client.patch("/expenses/recurring/", {"id": response.data["data"]["id"]}, format="json")
        self.assertEqual(stop.status_code, 200)
        self.assertFalse(RecurringExpense.objects.get().is_active)

    def test_restrictions(self):
        self.sub.status = "suspended"
        self.sub.save()
        self.assertEqual(self.client.post("/expenses/", self.body).status_code, 403)
        self.assertEqual(self.client.get("/expenses/").status_code, 200)

    def test_bill(self):
        storage = ExpenseAttachment._meta.get_field("file").storage
        with TemporaryDirectory() as folder, patch.object(storage, "location", folder):
            bill = SimpleUploadedFile("bill.pdf", b"%PDF-1.4 test")
            response = self.client.post("/expenses/", dict(self.body, file=bill))
            self.assertEqual(response.status_code, 201, response.data)
            path = "/expenses/bills/" + response.data["data"]["bill"] + "/"
            self.assertEqual(self.client.get(path).status_code, 200)
            self.owner.retailer = None
            self.assertEqual(self.client.get(path).status_code, 404)
