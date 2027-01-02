from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from branches.models import Branch
from inventory.models import PurchaseReturn, SalesReturn, StockAdjustment, StockBatch, StockTransfer
from masters.models import Category, Product, Supplier
from .tests import ReportTestBase


class ReportRowTests(ReportTestBase):
    def setUp(self):
        super().setUp()
        self.client = APIClient()
        self.scope = {"retailer": self.retailer, "branch": self.branch}
        self.client.force_authenticate(User.objects.create(username="reports", role="admin", **self.scope))

    def report(self, name, **params):
        response = self.client.get(f"/reports/{name}/", {"financial_year": "all", **params})
        self.assertEqual(response.status_code, 200, response.data)
        return response.json()["data"]

    def test_return_totals_cover_all_pages(self):
        supplier = Supplier.objects.create(retailer=self.retailer, name="Supplier", phone="9876543200")
        supplier.branches.add(self.branch)
        sale = self.create_sale(self.retailer, self.branch, 100)
        for amount in (5, 10):
            PurchaseReturn.objects.create(**self.scope, supplier=supplier, total_amount=amount)
            SalesReturn.objects.create(**self.scope, sales=sale, total_amount=amount, refund_amount=amount)
        for name in ("purchase-return", "sales-return"):
            with self.subTest(report=name):
                first = self.report(name, page=1, page_size=1)
                second = self.report(name, page=2, page_size=1)
                self.assertEqual(first["summary"]["return_count"], 2)
                self.assertEqual(first["summary"]["total_returns"], "15.00")
                self.assertEqual(len(first["data"]), 1)
                self.assertNotEqual(first["data"][0]["return_no"], second["data"][0]["return_no"])

    def test_stock_reports_render_rows(self):
        product = Product.objects.create(retailer=self.retailer, name="Soap",
            category=Category.objects.create(retailer=self.retailer, name="Care"))
        batch = StockBatch.objects.create(**self.scope, product=product, batch_no="A01",
            expiry_date=timezone.localdate() + timedelta(days=90), quantity=10, available_qty=10,
            purchase_price=3, sale_price=4, mrp=5)
        target = Branch.objects.create(retailer=self.retailer, name="Second")
        # Load historical rows without triggering stock processing signals.
        StockAdjustment.objects.bulk_create([StockAdjustment(**self.scope, product=product, batch=batch,
            adjustment_type="IN", adjustment_qty=2, reason="Count", unit_price=3, total_value=6, is_processed=True)])
        StockTransfer.objects.bulk_create([StockTransfer(**self.scope, product=product, batch=batch,
            from_branch=self.branch, to_branch=target, quantity=1, unit_cost=3, transfer_no="TR-01", total_cost=3)])
        adjustment, = self.report("stock-adjustment")
        transfer, = self.report("stock-transfer")
        self.assertEqual(adjustment["adjustment_qty"], 2)
        self.assertEqual(adjustment["batch_no"], "A01")
        self.assertEqual(transfer["to_name"], target.name)
        self.assertEqual(transfer["quantity"], 1)
