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

    def test_financial_periods_and_closing(self):
        from inventory.models import Sales
        from masters.models import Customer
        from rest_framework.exceptions import ValidationError
        from settings.models import FinancialYear

        today = timezone.localdate()
        yesterday = today - timedelta(days=1)
        previous = FinancialYear.objects.create(retailer=self.shop, name="Previous",
            start_date=today - timedelta(days=365), end_date=yesterday)
        current = FinancialYear.objects.create(retailer=self.shop, name="Current",
            start_date=today, end_date=today + timedelta(days=364), is_active=True)
        customer = Customer.objects.create(retailer=self.shop, branch=self.main, name="Customer", mobile="1234567890")
        invoices = []
        for amount in [100, 200]:
            invoices.append(Sales.objects.create(retailer=self.shop, branch=self.main, customer=customer,
                status="COMPLETED", total_amount=amount, paid_amount=20))
        old = invoices[0]
        Sales.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=1))
        old.refresh_from_db()
        url = "/reports/financial-year/"
        summary = self.api.get(url).data["data"]
        self.assertEqual(summary["selected"], current.pk)
        self.assertEqual(summary["previous"]["sales"], 100)
        self.assertEqual(summary["current"]["sales"], 200)
        self.assertEqual(summary["opening"]["receivable"], 80)
        self.assertEqual(summary["closing"]["receivable"], 260)
        self.assertEqual(self.api.get(url, {"financial_year": "all"}).data["data"]["selected"], None)
        self.assertEqual(self.api.get(url, {"financial_year": 99999}).status_code, 400)
        self.assertEqual(len(self.api.get("/reports/sales/").data["data"]["data"]), 1)
        self.assertEqual(len(self.api.get("/reports/sales/?financial_year=all").data["data"]["data"]), 2)
        settings_url = "/settings/financial-years/"
        self.assertEqual(self.api.post(f"{settings_url}{current.pk}/close/").status_code, 400)
        detail = f"{settings_url}{previous.pk}/"
        self.assertEqual(self.api.post(detail + "close/").status_code, 200)
        self.assertEqual(self.api.post(detail + "close/").status_code, 400)
        self.assertEqual(self.api.delete(detail).status_code, 400)
        self.assertEqual(self.api.put(detail, {"is_active": True}).status_code, 400)
        with self.assertRaises(ValidationError):
            old.save()
        self.assertEqual(float(self.api.get(url, {"financial_year": previous.pk}).data["data"]["closing"]["receivable"]), 80)
        from inventory.views.sale_settlements_views import collect_payment
        from expenses.models import Expense
        collect_payment(old, {"paid_amount": 30, "payment_method": "CASH"},
                        {"retailer": self.shop, "branch": self.main, "created_by": self.owner})
        self.assertEqual(self.api.get(url).data["data"]["opening"]["receivable"], 80)
        self.assertEqual(self.api.get(url).data["data"]["closing"]["receivable"], 230)
        historical = self.api.get("/reports/sales/", {"financial_year": previous.pk})
        self.assertEqual(float(historical.data["data"]["data"][0]["due_amount"]), 80)
        with self.assertRaises(ValidationError):
            Expense.objects.create(retailer=self.shop, branch=self.main, expense_date=yesterday, amount=10)

    def test_branch_year_overrides_default_without_exposing_other_branches(self):
        from settings.models import FinancialYear
        dates = dict(retailer=self.shop, start_date=timezone.localdate() - timedelta(days=5),
                     end_date=timezone.localdate(), is_active=True)
        default = FinancialYear.objects.create(name="Default", **dates)
        local = FinancialYear.objects.create(name="Main", branch=self.main, **dates)
        other = Branch.objects.create(retailer=self.shop, name="Second")
        hidden = FinancialYear.objects.create(name="Second", branch=other, **dates)
        self.owner.role = "admin"
        url = "/reports/financial-year/"
        self.assertEqual(self.api.get(url).data["data"]["selected"], local.id)
        self.assertEqual(self.api.get(url, {"financial_year": hidden.pk}).status_code, 400)
        self.assertEqual(self.api.post(f"/settings/financial-years/{default.pk}/close/").status_code, 404)

    def test_supplier_balance_carries_forward_after_payment(self):
        from inventory.models import Payment
        from inventory.services.payment_transaction_service import create_payment_transaction
        from masters.models import Supplier
        from settings.models import FinancialYear

        today = timezone.localdate()
        supplier = Supplier.objects.create(retailer=self.shop, name="Supplier", phone="1234567890", opening_balance=10)
        supplier.branches.add(self.main)
        bill = Payment.objects.create(retailer=self.shop, branch=self.main, supplier=supplier,
                                      amount=100, payment_method="CASH")
        yesterday = timezone.now() - timedelta(days=1)
        Payment.objects.filter(pk=bill.pk).update(created_at=yesterday)
        Supplier.objects.filter(pk=supplier.pk).update(created_at=yesterday)
        prior = FinancialYear.objects.create(retailer=self.shop, name="Prior",
            start_date=today - timedelta(days=365), end_date=today - timedelta(days=1))
        FinancialYear.objects.create(retailer=self.shop, name="New", start_date=today,
            end_date=today + timedelta(days=364), is_active=True)
        self.assertEqual(self.api.post(f"/settings/financial-years/{prior.pk}/close/").status_code, 200)
        create_payment_transaction(bill, 50, "CASH", created_by=self.owner)
        summary = self.api.get("/reports/financial-year/").data["data"]
        self.assertEqual(summary["opening"]["payable"], 110)
        self.assertEqual(summary["closing"]["payable"], 60)

    def test_only_owner_can_apply_a_retailer_year_to_every_branch(self):
        from settings.models import FinancialYear
        from settings.services.services import FinancialYearService

        dates = dict(start_date=timezone.localdate(), end_date=timezone.localdate() + timedelta(days=365))
        year = FinancialYear.objects.create(retailer=self.shop, name="Global", **dates)
        other = Branch.objects.create(retailer=self.shop, name="Second")
        for branch in [self.main, other, self.foreign]:
            FinancialYear.objects.create(retailer=branch.retailer, branch=branch,
                                         name="Local", is_active=True, **dates)
        foreign = FinancialYear.objects.create(retailer=self.foreign.retailer, name="Global", **dates)
        local = FinancialYear.objects.get(branch=self.main)
        def apply(record):
            return self.api.post(f"/settings/financial-years/{record.pk}/apply-all/")

        self.owner.role = "admin"
        self.assertEqual(apply(year).status_code, 403)
        self.owner.role = "superadmin"
        self.assertEqual(apply(foreign).status_code, 404)
        self.assertEqual(apply(local).status_code, 404)
        self.assertEqual(apply(year).data["overrides_cleared"], 2)
        for branch in [self.main, other]:
            self.assertEqual(FinancialYearService.get_active_financial_year(self.shop, branch), year)
            self.assertTrue(FinancialYear.objects.filter(branch=branch, is_active=False).exists())
        self.assertTrue(FinancialYear.objects.get(branch=self.foreign).is_active)
        self.assertEqual(apply(year).data["overrides_cleared"], 0)

    def test_apply_all_when_creating_a_year(self):
        from settings.models import FinancialYear
        dates = dict(start_date=timezone.localdate(), end_date=timezone.localdate() + timedelta(days=364))
        local = FinancialYear.objects.create(retailer=self.shop, branch=self.main, name="Local",
                                             is_active=True, **dates)
        payload = dict(name="Global", apply_all=True, is_active=False, **dates)
        url = "/settings/financial-years/"
        self.owner.role = "admin"
        self.assertEqual(self.api.post(url, payload, format="json").status_code, 403)
        self.owner.role = "superadmin"
        response = self.api.post(url, payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertTrue(response.data["data"]["is_active"])
        self.assertIsNone(response.data["data"]["branch"])
        local.refresh_from_db()
        self.assertFalse(local.is_active)
