from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import Retailer, User
from branches.models import Branch
from subscriptions.models import RetailerSubscription, SubscriptionPlan


class BranchManagementTests(TestCase):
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

    def create(self, name):
        return self.api.post("/branches/create/", {
            "name": name, "address": "Market Road", "phone": "0000000001",
        }, format="multipart")

    def test_manage_at_capacity(self):
        result = self.create("North")
        self.assertEqual(result.status_code, 201, result.content)
        pk = result.data["data"]["id"]
        self.assertEqual(result.data["data"]["code"], "BRN-0002")
        self.assertEqual(self.create("West").status_code, 400)
        self.assertEqual(self.api.patch(f"/branches/update/{pk}/", {"name": "South"}, format="multipart").status_code, 200)
        self.assertEqual(self.api.patch(f"/branches/deactivate/{pk}/").status_code, 200)
        self.assertEqual(self.api.patch(f"/branches/restore/{pk}/").status_code, 200)
        self.api.patch(f"/branches/deactivate/{pk}/")
        self.assertEqual(self.create("West").status_code, 201)
        self.assertEqual(self.api.patch(f"/branches/restore/{pk}/").status_code, 400)

    def test_scope(self):
        result = self.api.get("/branches/filter/?status=all").data
        self.assertEqual(result["max_branches"], 2)
        self.assertEqual(self.api.get("/auth/retailer-branding/").data["branch_name"], "Main")
        rows = result["data"]
        self.assertEqual([row["id"] for row in rows], [self.main.pk])
        self.assertEqual(self.api.patch(f"/branches/deactivate/{self.foreign.pk}/").status_code, 404)
        self.assertEqual(self.api.get(f"/branches/{self.foreign.pk}/").status_code, 404)
        self.owner.role = "admin"
        self.assertEqual(self.create("North").status_code, 403)
        self.assertEqual(self.api.get("/branches/").data["count"], 1)

    def test_overview(self):
        from inventory.models import Sales, SalesReturn, StockBatch
        from masters.models import Category, Manufacturer, Product

        url = f"/branches/{self.main.pk}/overview/"
        self.assertEqual(self.api.get(url).data["finance"]["revenue"], 0)
        self.assertEqual(self.api.get(f"/branches/{self.foreign.pk}/overview/").status_code, 404)
        scope = dict(retailer=self.shop, branch=self.main)
        other = Branch.objects.create(retailer=self.shop, name="West")
        User.objects.create(retailer=self.shop, branch=other, username="other")
        User.objects.create(**scope, username="cashier", is_active=False)
        product = Product.objects.create(retailer=self.shop, name="Item",
            category=Category.objects.create(**scope, name="Category"),
            manufacturer=Manufacturer.objects.create(**scope, name="Maker"))
        for days, qty in [(12, 8), (-2, 3)]:
            StockBatch.objects.create(**scope, product=product, batch_no=str(days), quantity=qty,
                available_qty=qty-1, reserved_qty=1, purchase_price=5, sale_price=9, mrp=10,
                expiry_date=timezone.localdate() + timedelta(days=days))
        sale = Sales.objects.create(**scope, invoice_no="A1", status="COMPLETED",
                                    total_amount=100, discount=10, paid_amount=60)
        Sales.objects.create(**scope, invoice_no="A2", status="DRAFT", total_amount=200)
        Sales.objects.create(retailer=self.shop, branch=other, invoice_no="A3", status="COMPLETED", total_amount=200)
        SalesReturn.objects.create(**scope, sales=sale, status="COMPLETED", total_amount=15)
        data = self.api.get(url).data
        self.assertEqual(data["finance"]["revenue"], 75)
        self.assertEqual(data["finance"]["due"], 30)
        self.assertEqual(data["users"], {"total": 2, "active": 1})
        self.assertEqual(data["inventory"]["total"], 11)
        self.assertEqual(data["inventory"]["available"], 7)
        self.assertEqual(data["inventory"]["value"], 55)
        for section, count in [("stock", 2), ("users", 2), ("sales", 1), ("returns", 1), ("expenses", 0)]:
            result = self.api.get(url, {"section": section, "records_only": "true"})
            self.assertEqual(result.data["count"], count)
        self.owner.role = "admin"
        self.assertEqual(self.api.get(url).status_code, 403)
