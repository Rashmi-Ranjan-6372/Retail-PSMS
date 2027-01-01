from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch
from rest_framework.test import APIClient
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.test import TestCase
from django.utils import timezone

from accounts.models import Retailer
from branches.models import Branch

from masters.models import Customer
from inventory.models.sales_models import Sales
from inventory.models.stock_transaction_models import StockTransaction

from reports.services import (
    DashboardService,
    ProfitLossService,
    PurchaseReportService,
    SalesReportService,
    StockReportService,
    apply_report_scope,
)


class ReportTestBase(TestCase):

    def setUp(self):

        self.retailer = Retailer.objects.create(
            name="Test Pharmacy",
            owner_name="Test Owner",
            mobile="9876543210",
            email="testpharmacy@example.com",
        )

        self.other_retailer = Retailer.objects.create(
            name="Other Pharmacy",
            owner_name="Other Owner",
            mobile="9876543211",
            email="otherpharmacy@example.com",
        )

        self.branch = Branch.objects.create(
            retailer=self.retailer,
            name="Main Branch",
            address="Cuttack",
            phone="9876543212",
        )

        self.other_branch = Branch.objects.create(
            retailer=self.other_retailer,
            name="Other Branch",
            address="Bhubaneswar",
            phone="9876543213",
        )

    def create_sale(
        self,
        retailer,
        branch,
        invoice_amount,
        paid_amount=Decimal("0.00"),
    ):

        return Sales.objects.create(
            retailer=retailer,
            branch=branch,
            total_amount=invoice_amount,
            discount=Decimal("0.00"),
            paid_amount=paid_amount,
        )

    def create_purchase(
        self,
        retailer,
        branch,
        amount,
    ):

        return StockTransaction.objects.create(
            retailer=retailer,
            branch=branch,
            transaction_type="PURCHASE",
            total_amount=amount,
        )


class ReportScopeTest(ReportTestBase):

    def test_retailer_scope(self):

        self.create_sale(
            self.retailer,
            self.branch,
            Decimal("1000.00"),
        )

        self.create_sale(
            self.other_retailer,
            self.other_branch,
            Decimal("2000.00"),
        )

        queryset = apply_report_scope(
            Sales.objects.all(),
            retailer=self.retailer,
        )

        self.assertEqual(queryset.count(), 1)

    def test_branch_scope(self):

        self.create_sale(
            self.retailer,
            self.branch,
            Decimal("1000.00"),
        )

        queryset = apply_report_scope(
            Sales.objects.all(),
            retailer=self.retailer,
            branch=self.branch,
        )

        self.assertEqual(queryset.count(), 1)

    def test_scope_required(self):

        with self.assertRaises(ValidationError):

            apply_report_scope(
                Sales.objects.all(),
            )


class DashboardReportTest(ReportTestBase):

    def test_yesterday_comparison_is_scoped_and_profit_is_restricted(self):
        previous = timezone.now() - timedelta(days=1)
        other = Branch.objects.create(retailer=self.retailer, name="Second", address="A", phone="9876543221")
        for branch in (self.branch, other, self.other_branch):
            purchase = self.create_purchase(branch.retailer, branch, Decimal("62"))
            StockTransaction.objects.filter(pk=purchase.pk).update(created_at=previous)
        self.create_purchase(self.retailer, self.branch, Decimal("12"))
        data = DashboardService.get_dashboard(self.retailer, self.branch)
        self.assertEqual(data["purchases_yesterday"], Decimal("62"))
        self.assertEqual(data["purchases_today"], Decimal("12"))
        self.assertIsNone(data["gross_profit_yesterday"])
        self.assertIsNone(data["net_profit_yesterday"])
        self.assertIsNone(data["expenses_yesterday"])
        owner = DashboardService.get_dashboard(self.retailer, include_profit=True)
        self.assertEqual(owner["purchases_yesterday"], Decimal("124"))
        self.assertEqual(owner["net_profit_yesterday"], Decimal("0"))
        sale = self.create_sale(self.retailer, self.branch, Decimal("55"))
        Sales.objects.filter(pk=sale.pk).update(created_at=previous, status="COMPLETED")
        owner = DashboardService.get_dashboard(self.retailer, self.branch, include_profit=True)
        self.assertEqual(owner["billing"][-2]["amount"], Decimal("55"))
        self.assertIsNone(owner["net_profit_yesterday"])
        self.assertEqual(owner["net_profit_today"], Decimal("0"))

    def test_dashboard_billing(self):
        from reports.serializers.serializers import DashboardSerializer

        sale = self.create_sale(self.retailer, self.branch, Decimal("85"))
        Sales.objects.filter(pk=sale.pk).update(status="COMPLETED")
        self.create_sale(self.retailer, self.branch, Decimal("99"))
        self.create_purchase(self.retailer, self.branch, Decimal("45"))
        self.create_purchase(self.other_retailer, self.other_branch, Decimal("40"))
        data = DashboardSerializer(DashboardService.get_dashboard(self.retailer)).data
        self.assertEqual([row["id"] for row in data["recent_invoices"]], [sale.pk])
        self.assertEqual(data["available_batches"], 0)
        self.assertEqual(len(data["billing"]), 7)
        self.assertEqual(data["billing"][-1]["amount"], "85.00")
        self.assertEqual(data["billing"][-1]["invoices"], 1)
        self.assertEqual(data["billing"][0]["invoices"], 0)
        self.assertEqual(data["purchases_today"], "45.00")

    def test_dashboard_summary(self):

        self.create_sale(
            self.retailer,
            self.branch,
            Decimal("1000.00"),
            Decimal("500.00"),
        )

        response = DashboardService.get_dashboard(
            retailer=self.retailer,
        )

        self.assertEqual(
            response["total_sales"],
            Decimal("1000.00"),
        )

        self.assertEqual(
            response["invoice_count"],
            1,
        )

        self.assertEqual(
            response["total_stock"],
            Decimal("0.00"),
        )

    def test_dashboard_retailer_isolation(self):

        self.create_sale(
            self.retailer,
            self.branch,
            Decimal("1000.00"),
        )

        self.create_sale(
            self.other_retailer,
            self.other_branch,
            Decimal("2000.00"),
        )

        response = DashboardService.get_dashboard(
            retailer=self.retailer,
        )

        self.assertEqual(
            response["total_sales"],
            Decimal("1000.00"),
        )

        self.assertEqual(
            response["invoice_count"],
            1,
        )


class SalesReportTest(ReportTestBase):

    def test_sales_report_summary(self):

        self.create_sale(
            self.retailer,
            self.branch,
            Decimal("1000.00"),
            Decimal("600.00"),
        )

        response = SalesReportService.get_sales_report(
            retailer=self.retailer,
        )

        summary = response["summary"]

        self.assertEqual(
            summary["total_sales"],
            Decimal("1000.00"),
        )

        self.assertEqual(
            summary["total_paid"],
            Decimal("600.00"),
        )

        self.assertEqual(
            summary["total_due"],
            Decimal("400.00"),
        )

        self.assertEqual(
            summary["invoice_count"],
            1,
        )

    def test_sales_report_retailer_isolation(self):

        self.create_sale(
            self.retailer,
            self.branch,
            Decimal("1000.00"),
        )

        self.create_sale(
            self.other_retailer,
            self.other_branch,
            Decimal("2000.00"),
        )

        response = SalesReportService.get_sales_report(
            retailer=self.retailer,
        )

        self.assertEqual(
            response["summary"]["invoice_count"],
            1,
        )

    def test_sales_report_branch_filter(self):

        self.create_sale(
            self.retailer,
            self.branch,
            Decimal("1000.00"),
        )

        response = SalesReportService.get_sales_report(
            retailer=self.retailer,
            branch=self.branch,
        )

        self.assertEqual(
            response["summary"]["total_sales"],
            Decimal("1000.00"),
        )


class PurchaseReportTest(ReportTestBase):

    def test_purchase_report_summary(self):

        self.create_purchase(
            self.retailer,
            self.branch,
            Decimal("5000.00"),
        )

        response = PurchaseReportService.get_report(
            retailer=self.retailer,
        )

        self.assertEqual(
            response["summary"]["total_purchase"],
            Decimal("5000.00"),
        )

        self.assertEqual(
            response["summary"]["purchase_count"],
            1,
        )

    def test_purchase_report_retailer_isolation(self):

        self.create_purchase(
            self.retailer,
            self.branch,
            Decimal("5000.00"),
        )

        self.create_purchase(
            self.other_retailer,
            self.other_branch,
            Decimal("8000.00"),
        )

        response = PurchaseReportService.get_report(
            retailer=self.retailer,
        )

        self.assertEqual(
            response["summary"]["total_purchase"],
            Decimal("5000.00"),
        )

        self.assertEqual(
            response["summary"]["purchase_count"],
            1,
        )


class ProfitLossReportTest(ReportTestBase):

    def test_profit_loss_report(self):

        self.create_sale(
            self.retailer,
            self.branch,
            Decimal("10000.00"),
        )

        self.create_purchase(
            self.retailer,
            self.branch,
            Decimal("6000.00"),
        )

        response = ProfitLossService.get_report(
            retailer=self.retailer,
        )

        self.assertEqual(
            response["overall"]["sales"],
            Decimal("10000.00"),
        )

        self.assertEqual(
            response["overall"]["purchase"],
            Decimal("6000.00"),
        )

        self.assertIsNone(
            response["overall"]["profit"],
        )

        self.assertIsInstance(
            response["branch_wise"],
            list,
        )

        self.assertIn(
            "COGS",
            response["message"],
        )


class StockReportTest(ReportTestBase):

    def test_stock_report_empty_summary(self):

        response = StockReportService.get_report(
            retailer=self.retailer,
        )

        self.assertEqual(
            response["summary"]["total_stock"],
            Decimal("0.00"),
        )

        self.assertEqual(
            response["summary"]["batch_count"],
            0,
        )

        self.assertEqual(
            response["data"].count(),
            0,
        )


class RetailerReportEndpointTest(ReportTestBase):
    @patch("reports.views.views.create_audit_log")
    def test_customer_ledger_defaults_to_all_customers_in_scope(self, audit):
        client = APIClient()
        user = SimpleNamespace(pk=1, role="admin", retailer=self.retailer, branch=self.branch,
                               is_active=True, is_authenticated=True, is_superuser=False)
        client.force_authenticate(user=user)
        url = "/reports/customer-ledger/"
        second = Branch.objects.create(retailer=self.retailer, name="Second", phone="9876543220")
        customers = []
        for index, branch in enumerate([self.branch, self.branch, second, self.other_branch]):
            customer = Customer.objects.create(retailer=branch.retailer, branch=branch,
                                               name=f"Customer {index}", mobile=f"987654323{index}")
            customers.append(customer)
            Sales.objects.create(retailer=branch.retailer, branch=branch, customer=customer,
                                 total_amount=Decimal("12.00"), status="COMPLETED")
        self.create_sale(self.retailer, self.branch, Decimal("5.00"))
        rows = client.get(url).json()["data"]
        self.assertEqual(len(rows), 2)
        self.assertEqual(client.get(url, {"customer": customers[0].pk}).json()["data"], rows[1:])
        self.assertEqual(client.get(url, {"customer": customers[2].pk}).json()["data"], [])
        self.assertEqual(client.get(url, {"customer": "bad"}).status_code, 400)
        self.assertEqual(client.get(url, {"page": 2, "page_size": 1}).json()["data"], rows[1:])
        user.role = "superadmin"
        self.assertEqual(len(client.get(url).json()["data"]), 3)

    @patch("reports.views.views.create_audit_log")
    def test_admin_reports(self, audit):
        client = APIClient()
        client.force_authenticate(user=SimpleNamespace(
            pk=1, role="admin", retailer=self.retailer, branch=self.branch,
            is_active=True, is_authenticated=True, is_superuser=False,
        ))
        self.create_sale(self.retailer, self.branch, Decimal("100.00"))
        self.create_sale(self.other_retailer, self.other_branch, Decimal("200.00"))
        self.create_purchase(self.retailer, self.branch, Decimal("50.00"))
        for path, count in [("sales", 1), ("purchase", 1), ("stock", 0)]:
            with self.subTest(path=path):
                data = client.get(f"/reports/{path}/").json()["data"]
                self.assertEqual(len(data["data"]), count)
                self.assertIn("summary", data)
        for path in ["expiry", "low-stock", "customer-ledger", "supplier-ledger", "product-ledger"]:
            with self.subTest(path=path):
                params = {path.split("-")[0]: 1} if path.endswith("ledger") else {}
                self.assertEqual(client.get(f"/reports/{path}/", params).json()["data"], [])
        overall = client.get("/reports/profit-loss/").json()["data"]["overall"]
        self.assertIsNone(overall["profit"])
        self.assertEqual(Decimal(overall["sales"]), Decimal("100.00"))


class ReportDefaultYearTests(ReportTestBase):
    def test_future_active_year_only_falls_back_for_default_reports(self):
        from datetime import date
        from reports.periods import resolve_year
        from settings.models import FinancialYear

        def selected(key, branch=None):
            request = SimpleNamespace(query_params={"financial_year": key})
            return resolve_year(request, self.retailer, branch)

        future = FinancialYear.objects.create(
            retailer=self.retailer, name="Future", is_active=True,
            start_date=date(2028, 4, 1), end_date=date(2029, 3, 31),
        )
        with patch("reports.periods.localdate", return_value=date(2026, 12, 31)):
            self.assertEqual(selected("default"), future)
            current = FinancialYear.objects.create(
                retailer=self.retailer, name="Current",
                start_date=date(2026, 4, 1), end_date=date(2027, 3, 31),
            )
            self.assertEqual(selected("default"), current)
            self.assertEqual(selected("active"), future)
            self.assertEqual(selected(str(future.pk)), future)
            self.assertIsNone(selected("all"))
            branch_year = FinancialYear.objects.create(
                retailer=self.retailer, branch=self.branch, name="Branch current",
                start_date=current.start_date, end_date=current.end_date,
            )
            self.assertEqual(selected("default", self.branch), branch_year)
            self.assertEqual(selected("default", self.other_branch), current)
            future.refresh_from_db()
            self.assertTrue(future.is_active)
