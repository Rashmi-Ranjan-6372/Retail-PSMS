from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import Retailer, User
from branches.models import Branch
from subscriptions.models import RetailerSubscription, SubscriptionPlan


class RetailerMastersTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.today = timezone.localdate()
        self.plan = SubscriptionPlan.objects.create(name="Starter", plan_type="starter")
        self.login("one")

    def login(self, name):
        shop = Retailer.objects.create(name=name, email=f"{name}@example.org")
        branch = Branch.objects.create(name=name, retailer=shop, phone="1234567890")
        RetailerSubscription.objects.create(
            retailer=shop, plan=self.plan, billing_cycle="monthly", status="active",
            start_date=self.today, expiry_date=self.today + timedelta(days=30),
        )
        self.api.force_authenticate(User.objects.create(
            username=name, retailer=shop, branch=branch, role="superadmin",
        ))

    def call(self, method, path, data=None):
        response = getattr(self.api, method)("/masters/" + path, data, format="json")
        self.assertIn(response.status_code, [200, 201], (path, response.content))
        return response.data.get("data")

    def exercise(self, section, data, direct=False):
        root = section + "/"
        self.call("post", root if direct else root + "create/", data)
        rows = self.call("get", root)
        self.assertEqual(len(rows), 1, section)
        pk = rows[0]["id"]
        detail = f"{pk}/"
        key = "variant_name" if section == "product-variant" else "name"
        self.call("patch", root + ("" if direct else "update/") + detail, {**data, key: "Edited"})
        if section == "product-variant":
            for active in [False, True]:
                self.call("patch", root + detail, {"is_active": active})
        else:
            method = "post" if section == "products-categories" else "patch"
            restore = "restore" if section in ["products-categories", "manufacturers"] else "activate"
            self.call(method, root + "deactivate/" + detail)
            inactive = self.call("get", root + ("inactive/" if section == "customers" else "?is_active=false"))
            self.assertEqual([row["id"] for row in inactive], [pk])
            self.call(method, root + restore + "/" + detail)
        self.assertTrue(self.call("get", root)[0]["is_active"])
        return pk

    def test_catalog(self):
        category = self.exercise("products-categories", {"name": "Tablets"}, True)
        maker = self.exercise("manufacturers", {"name": "Maker"})
        product = self.exercise("products", dict(name="Sample", category=category, manufacturer=maker))
        self.exercise("product-variant", dict(product=product, variant_name="Box", units_per_pack=10), True)
        self.exercise("sales-offers", dict(
            name="Discount", offer_type="PRODUCT_DISCOUNT", product=product,
            discount_type="PERCENTAGE", discount_percentage="10.00",
            start_date=self.today.isoformat(), end_date=(self.today + timedelta(days=10)).isoformat(),
        ))
        self.login("two")
        for path in ("products", "manufacturers", "products-categories", "product-variant", "sales-offers"):
            self.assertEqual(self.call("get", path + "/"), [])
        denied = self.api.post("/masters/product-variant/", {"product": product, "variant_name": "Box2"})
        self.assertEqual(denied.status_code, 400)

    def test_customers(self):
        self.exercise("customers", dict(name="Customer", mobile="1234567890"), True)
        self.login("two")
        self.assertEqual(self.call("get", "customers/"), [])
        self.exercise("customers", dict(name="Other", mobile="1234567890"), True)

    def test_suppliers(self):
        self.exercise("suppliers", dict(name="Supplier", phone="1234567890"))

    def test_optional_category_codes(self):
        for name in ("First", "Second"):
            self.call("post", "products-categories/", {"name": name, "code": ""})
        self.assertEqual(len(self.call("get", "products-categories/")), 2)
