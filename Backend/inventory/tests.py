from datetime import timedelta
from subscriptions.models import SubscriptionPlan, RetailerSubscription

from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import Retailer, User
from branches.models import Branch
from masters.models.products_models import Category, Product
from masters.models import Supplier, Customer, RetailerCustomer
from inventory.models import Payment, PurchaseReturn, Sales, Receipt
from inventory.models.stock_batch_models import StockBatch
from inventory.models.stock_transaction_models import StockTransaction
from inventory.services.stock_service import process_stock_transfer


# Keep API rate counters separate from other apps that reuse the same test user IDs.
@override_settings(
    CACHES={
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "inventory-tests",
        }
    }
)
class InventoryTests(TestCase):
    def setUp(self):
        shop = Retailer.objects.create(
            name="Test",
            owner_name="Owner",
            mobile="9876543210",
            email="test@example.org",
        )
        self.source = Branch.objects.create(
            retailer=shop, name="Main", phone="9876543211", address="A"
        )
        self.target = Branch.objects.create(
            retailer=shop, name="Second", phone="9876543212", address="B"
        )
        user = User.objects.create(
            username="manager", role="admin", retailer=shop, branch=self.source
        )
        self.client = APIClient()
        self.client.force_authenticate(user)
        product = Product.objects.create(
            retailer=shop,
            name="Example",
            category=Category.objects.create(retailer=shop, name="General"),
        )
        self.plan = SubscriptionPlan.objects.create(
            name="Professional", plan_type="professional", max_branches=5
        )
        self.subscription = RetailerSubscription.objects.create(
            retailer=shop,
            plan=self.plan,
            start_date=timezone.localdate(),
            expiry_date=timezone.localdate() + timedelta(days=30),
        )
        response = self.client.post(
            "/inventory/stock-batches/",
            {
                "branch": self.source.pk,
                "product": product.pk,
                "quantity": 10,
                "available_qty": 10,
                "batch_no": "A1",
                "expiry_date": timezone.localdate() + timedelta(days=90),
                "purchase_price": "5",
                "sale_price": "6",
                "mrp": "7",
            },
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.batch = StockBatch.objects.get(pk=response.data["id"])
        self.fields = dict(
            branch=self.source.pk, product=product.pk, batch=self.batch.pk
        )

    def test_insights_stock_timeline_and_profit(self):
        url = "/inventory/insights/"
        body = self.sale_input()
        self.client.post("/inventory/sales/", body, format="json")

        def rows(section, **params):
            result = self.client.get(
                url, dict(section=section, branch=self.source.pk, **params)
            )
            self.assertEqual(result.status_code, 200, result.data)
            return result.data["rows"]

        self.assertEqual(rows("runway")[0]["days_left"], 45)
        self.assertEqual(rows("recall", batch="a1")[0]["sold"], 4)
        timeline = rows("timeline", customer=body["customer"])
        sale = next(row for row in timeline if row["event"] == "Sale")
        self.assertEqual(sale["lines"][0]["qty"], 4)
        self.assertEqual(sale["outstanding"], 17)
        self.assertEqual(sum(map(sum, rows("heatmap"))), 1)
        self.assertNotIn("profit", rows("daily")[0])
        self.assertEqual(rows("leakage")[0]["amount"], 2)
        self.assertEqual(
            self.client.get(url, {"branch": self.target.pk}).status_code, 403
        )
        for section in ("comparison", "goals", "transfers"):
            self.assertEqual(
                self.client.get(url, {"section": section}).status_code, 403
            )
        self.assertEqual(
            self.client.post(
                url, dict(action="lost", product="Example", unit="pack", quantity=3)
            ).status_code,
            200,
        )
        self.assertEqual(rows("lost")[0]["quantity"], 3)
        owner = User.objects.create(
            username="owner", role="superadmin", retailer=self.source.retailer
        )
        self.client.force_authenticate(owner)
        self.assertEqual(rows("summary")[0]["profit"], 2)
        self.assertEqual(len(rows("comparison")), 2)
        self.client.post(
            url, dict(action="goals", branch=self.source.pk, sales=500, profit=50)
        )
        self.assertEqual(rows("goals")[0]["target"], 500)

    def test_purchase_and_stock_insights(self):
        data = self.purchase_input()
        self.client.post("/inventory/purchases/", data, format="json")

        def rows(section, **params):
            return self.client.get(
                "/inventory/insights/",
                dict(section=section, branch=self.source.pk, **params),
            ).data["rows"]

        self.assertEqual(
            rows("prices", product=self.batch.product_id)[0]["pack_cost"], 10.25
        )
        self.assertEqual(rows("suppliers")[0]["supplier"], "Wholesale")
        self.assertEqual(rows("returns")[0]["batch"], "B1")
        self.assertEqual(len(rows("expiry")), 2)
        StockBatch.objects.filter(pk=self.batch.pk).update(
            created_at=timezone.now() - timedelta(days=95)
        )
        self.assertEqual(rows("dead")[0]["batch"], "A1")
        self.assertEqual(self.client.get("/reports/platform-health/").status_code, 403)
        admin = User.objects.create(
            username="platform", is_superuser=True, role="platform_owner"
        )
        self.client.force_authenticate(admin)
        for section in ("api", "jobs", "onboarding", "retailers", "decline", "backups"):
            result = self.client.get("/reports/platform-health/", {"section": section})
            self.assertEqual(result.status_code, 200, result.data)

    def test_transfer_suggestions_preserve_source_minimum(self):
        owner = User.objects.create(
            username="owner", role="superadmin", retailer=self.source.retailer
        )
        self.client.force_authenticate(owner)
        product = self.batch.product
        product.minimum_stock = 10
        product.reorder_quantity = 20
        product.save()
        StockBatch.objects.create(
            branch=self.target,
            retailer=self.source.retailer,
            product=product,
            quantity=17,
            available_qty=17,
            expiry_date=self.batch.expiry_date,
            batch_no="T1",
            sale_price=6,
            purchase_price=5,
            mrp=7,
        )
        result = self.client.get(
            "/inventory/insights/", {"section": "transfers", "branch": self.source.pk}
        )
        self.assertEqual(result.data["rows"][0]["transfer"], 7)
        for limit, count in [(0, 1), (1, 0)]:
            SubscriptionPlan.objects.filter(pk=self.plan.pk).update(max_branches=limit)
            result = self.client.get(
                "/inventory/insights/",
                {"section": "transfers", "branch": self.source.pk},
            )
            self.assertEqual(len(result.data["rows"]), count)

    def test_reorder_threshold_and_branch_isolation(self):
        from inventory.models import PurchaseOrder

        url = "/inventory/operations/"
        supplier = Supplier.objects.create(
            retailer=self.source.retailer, name="Stockist", phone="8000000003"
        )
        supplier.branches.add(self.source)
        product = self.batch.product
        product.minimum_stock = 0
        product.save()
        self.assertFalse(self.client.get(url, {"section": "reorder"}).data["data"])
        self.batch.expiry_date = timezone.localdate() - timedelta(days=1)
        self.batch.save()
        line = self.client.get(url, {"section": "reorder"}).data["data"][0]
        self.assertEqual(line["available"], 0)
        payload = dict(
            action="reorder",
            branch=self.target.pk,
            status="Ordered",
            items=[dict(line, supplier_id=supplier.pk, price=4, quantity=12)],
        )
        self.assertEqual(self.client.post(url, payload, format="json").status_code, 403)
        payload["branch"] = self.source.pk
        payload["items"][0]["available"] = 1
        self.assertEqual(self.client.post(url, payload, format="json").status_code, 400)
        payload["items"][0]["available"] = 0
        self.assertEqual(self.client.post(url, payload, format="json").status_code, 200)
        order = PurchaseOrder.objects.get()
        self.assertEqual((order.quantity, order.status), (12, "Ordered"))
        self.assertEqual(
            self.client.get(url, {"section": "reorder"}).data["pending"], 1
        )

    def test_quick_reorder_groups_lines_and_protects_pending_stock(self):
        from inventory.models import PurchaseOrder, StockTransactionItem

        url = "/inventory/operations/"
        shop = self.source.retailer
        supplier = Supplier.objects.create(
            retailer=shop, name="Local", phone="8000000001"
        )
        supplier.branches.add(self.source)
        other = Supplier.objects.create(retailer=shop, name="Other", phone="8000000002")
        other.branches.add(self.target)
        product = self.batch.product
        product.preferred_supplier = supplier
        product.reorder_quantity = 25
        product.save()
        purchase = StockTransaction.objects.create(
            retailer=shop,
            branch=self.source,
            transaction_type="PURCHASE",
            supplier=supplier,
        )
        StockTransactionItem.objects.create(
            retailer=shop,
            branch=self.source,
            transaction=purchase,
            product=product,
            batch=self.batch,
            purchase_price=5,
            sale_price=6,
            qty=10,
            movement_type="IN",
        )
        second = Product.objects.create(
            retailer=shop, category=product.category, name="Second"
        )
        StockBatch.objects.create(
            retailer=shop,
            branch=self.source,
            product=second,
            batch_no="B2",
            expiry_date=self.batch.expiry_date,
            purchase_price=3,
            sale_price=4,
            mrp=5,
        )
        response = self.client.get(url, {"section": "reorder"})
        self.assertEqual(response.status_code, 200, response.data)
        empty, low = response.data["data"]
        self.assertEqual((empty["available"], empty["quantity"]), (0, 30))
        self.assertEqual((low["supplier_id"], low["quantity"]), (supplier.pk, 25))
        self.assertEqual(low["prices"][supplier.pk]["price"], 5)
        payload = dict(
            action="reorder",
            branch=self.source.pk,
            status="Draft",
            items=[
                dict(empty, supplier_id=other.pk, price=3),
                dict(low, price=5),
            ],
        )
        self.assertEqual(self.client.post(url, payload, format="json").status_code, 400)
        self.assertFalse(PurchaseOrder.objects.exists())
        payload["items"][0]["supplier_id"] = supplier.pk
        result = self.client.post(url, payload, format="json")
        self.assertEqual(result.status_code, 200, result.data)
        self.assertEqual(self.client.post(url, payload, format="json").status_code, 400)
        orders = PurchaseOrder.objects.all()
        self.assertEqual(orders.count(), 2)
        self.assertEqual(orders.first().order_number, orders.last().order_number)
        for action in ("Ordered", "Received"):
            response = self.client.post(
                url, {"action": action, "id": orders.first().pk}
            )
            self.assertEqual(response.status_code, 200, response.data)
            self.assertEqual(orders.filter(status=action).count(), 2)
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.available_qty, 10)

    def test_expired_stock_is_visible_only_in_inventory_and_cannot_be_sold(self):
        batches = "/inventory/stock-batches/"
        sale = self.sale_input()
        self.assertEqual(
            self.client.get(batches, {"sellable": "true"}).data["count"], 1
        )
        for days, flagged in [(-1, False), (30, True)]:
            with self.subTest(days=days, flagged=flagged):
                StockBatch.objects.filter(pk=self.batch.pk).update(
                    expiry_date=timezone.localdate() + timedelta(days=days),
                    is_expired=flagged,
                )
                self.assertEqual(self.client.get(batches).data["count"], 1)
                self.assertEqual(
                    self.client.get(batches, {"sellable": "true"}).data["count"], 0
                )
                for item in (
                    {"batch": self.batch.pk},
                    {"product": self.batch.product_id},
                ):
                    response = self.client.post(
                        "/inventory/sales/",
                        {**sale, "items": [{**item, "qty": 4}]},
                        format="json",
                    )
                    self.assertEqual(response.status_code, 400, response.data)
                self.batch.refresh_from_db()
                self.assertEqual(self.batch.available_qty, 10)
                self.assertFalse(Sales.objects.exists())

    def test_frequent_customers_count_distinct_days(self):
        data = self.sale_input()
        data["items"][0]["qty"] = 2

        def visits():
            return self.client.get("/reports/dashboard/").json()["data"][
                "frequent_customers"
            ]

        for _ in range(3):
            response = self.client.post("/inventory/sales/", data, format="json")
            self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(visits(), [])
        oldest = Sales.objects.order_by("pk").first()
        earlier = Sales.objects.filter(pk=oldest.pk)
        earlier.update(created_at=timezone.now() - timedelta(days=29))
        self.assertEqual(
            visits(),
            [
                {
                    "customer_id": data["customer"],
                    "customer__name": "Example",
                    "visit_days": 2,
                    "last_visit": timezone.localdate().isoformat(),
                }
            ],
        )
        earlier.update(branch=self.target)
        self.assertEqual(visits(), [])
        earlier.update(
            branch=self.source, created_at=timezone.now() - timedelta(days=30)
        )
        self.assertEqual(visits(), [])

    def test_dashboard_top_five(self):
        items = []
        for qty in range(1, 7):
            product = Product.objects.create(
                retailer=self.source.retailer,
                name=f"Medicine {qty}",
                category=self.batch.product.category,
            )
            batch = StockBatch.objects.create(
                retailer=self.source.retailer,
                branch=self.source,
                product=product,
                batch_no=f"B{qty}",
                quantity=20,
                available_qty=20,
                purchase_price=5,
                sale_price=6,
                mrp=7,
                expiry_date=self.batch.expiry_date,
            )
            items.append(dict(batch=batch.pk, qty=qty))
        sale = self.client.post(
            "/inventory/sales/",
            {
                **self.sale_input(),
                "items": items,
            },
            format="json",
        )
        self.assertEqual(sale.status_code, 201, sale.data)
        ranked = self.client.get("/reports/dashboard/").json()["data"]["top_products"]
        self.assertEqual(
            [(row["product__name"], row["units"]) for row in ranked],
            [(f"Medicine {qty}", qty) for qty in range(6, 1, -1)],
        )
        Sales.objects.update(created_at=timezone.now() - timedelta(days=8))
        self.assertEqual(
            self.client.get("/reports/dashboard/").json()["data"]["top_products"], []
        )

    def test_dashboard_branch_selection(self):
        url = "/reports/dashboard/"
        self.assertEqual(
            self.client.get(url, {"branch": self.target.pk}).status_code, 403
        )
        owner = User.objects.create(
            username="owner", role="superadmin", retailer=self.source.retailer
        )
        self.client.force_authenticate(owner)
        self.client.post("/inventory/sales/", self.sale_input(), format="json")
        main = self.client.get(url, {"branch": self.source.pk}).json()["data"]
        other = self.client.get(url, {"branch": self.target.pk}).json()["data"]
        self.assertEqual(main["sections"]["branch_name"], "Main")
        self.assertEqual(main["sections"]["customers"], 1)
        self.assertEqual(main["billing"][-1]["invoices"], 1)
        self.assertEqual(other["sections"]["customers"], 0)
        self.assertEqual(other["billing"][-1]["invoices"], 0)
        self.assertEqual(main["gross_profit_today"], "2.00")
        self.assertEqual(other["gross_profit_today"], "0.00")
        self.assertEqual(other["top_products"], [])
        self.assertEqual(
            main["top_products"],
            [
                {
                    "product_id": self.batch.product_id,
                    "product__name": "Example",
                    "units": 4,
                }
            ],
        )
        self.assertEqual(other["available_units"], 0)
        self.assertEqual(other["recent_invoices"], [])
        self.assertEqual(self.client.get(url).json()["data"]["available_units"], 6)
        Branch.objects.filter(pk=self.target.pk).update(is_active=False)
        self.assertEqual(
            self.client.get(url, {"branch": self.target.pk}).status_code, 400
        )
        self.assertEqual(self.client.get(url, {"branch": "invalid"}).status_code, 400)

    def test_dashboard_available_stock(self):
        self.assertNotIn(
            "sections", self.client.get("/reports/dashboard/").json()["data"]
        )
        owner = User.objects.create(
            username="owner", role="superadmin", retailer=self.source.retailer
        )
        self.client.force_authenticate(owner)
        batches = StockBatch.objects.filter(pk=self.batch.pk)
        batches.update(expiry_date=timezone.localdate() + timedelta(days=30))
        response = self.client.get("/reports/dashboard/")
        self.assertEqual(response.status_code, 200, response.content)
        data = response.json()["data"]
        self.assertEqual(data["sections"]["active_users"], 2)
        self.assertIsNone(data["sections"]["last_backup"])
        self.assertEqual(data["available_units"], 10)
        self.assertEqual(data["expiring_count"], 1)
        self.assertEqual(data["expiring_batches"][0]["product__name"], "Example")
        batches.update(expiry_date=timezone.localdate() - timedelta(days=1))
        data = self.client.get("/reports/dashboard/").json()["data"]
        self.assertEqual(data["available_units"], 0)
        self.assertEqual(data["expiring_batches"], [])

    def test_inventory_lists(self):
        for path in [
            "stock-batches",
            "stock-adjustments",
            "stock-transfer",
            "stock-transactions",
            "expiry-damage",
        ]:
            with self.subTest(path=path):
                response = self.client.get(f"/inventory/{path}/")
                self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(
            self.client.get("/inventory/stock-transfer/destinations/").json(),
            [{"id": self.target.pk, "name": self.target.name}],
        )

    def test_transfer_once(self):
        data = dict(
            self.fields,
            from_branch=self.source.pk,
            to_branch=self.target.pk,
            quantity=3,
            unit_cost="5",
        )
        response = self.client.post("/inventory/stock-transfer/", data)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["status"], "RECEIVED")
        with self.assertRaises(ValueError):
            process_stock_transfer(response.data["id"])
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.available_qty, 7)
        self.assertEqual(StockBatch.objects.get(branch=self.target).available_qty, 3)

    def test_adjustment_once(self):
        data = dict(
            self.fields,
            adjustment_type="OUT",
            adjustment_qty=2,
            unit_price="5",
            reason="Count",
        )
        response = self.client.post("/inventory/stock-adjustments/", data)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertTrue(response.data["is_processed"])
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.available_qty, 8)

    def test_supplier_and_product_ledgers_with_optional_filters(self):
        purchase = self.purchase_input()
        response = self.client.post("/inventory/purchases/", purchase, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        response = self.client.post(
            "/inventory/sales/", self.sale_input(), format="json"
        )
        self.assertEqual(response.status_code, 201, response.data)
        for key, pk, count in [
            ("supplier", purchase["supplier"], 1),
            ("product", self.batch.product_id, 2),
        ]:
            url = f"/reports/{key}-ledger/"
            rows = self.client.get(url).json()["data"]
            self.assertEqual(len(rows), count)
            self.assertEqual(self.client.get(url, {key: pk}).json()["data"], rows)
            self.assertEqual(self.client.get(url, {key: pk + 1}).json()["data"], [])
            self.assertEqual(self.client.get(url, {key: "bad"}).status_code, 400)
            page = self.client.get(url, {"page": 1, "page_size": 1}).json()
            self.assertEqual(page["count"], count)
            self.assertEqual(page["data"], rows[:1])

        other = User.objects.create(
            username="other",
            retailer=self.source.retailer,
            role="admin",
            branch=self.target,
        )
        self.client.force_authenticate(other)
        for key in ["supplier", "product"]:
            self.assertEqual(
                self.client.get(f"/reports/{key}-ledger/").json()["data"], []
            )

    def test_expiry_report_remaining_value_and_recorded_loss(self):
        url = "/reports/expiry/"
        today = timezone.localdate()
        StockBatch.objects.update(expiry_date=today)
        self.assertEqual(self.client.get(url).data["data"], [])
        supplier_id = self.purchase_input()["supplier"]
        StockBatch.objects.update(
            expiry_date=today - timedelta(days=1),
            supplier_id=supplier_id,
            is_expired=False,
        )
        row = self.client.get(url).json()["data"][0]
        self.assertTrue(row["is_expired"])
        self.assertEqual(row["status"], "Expired")
        self.assertEqual(row["supplier"], "Wholesale")
        self.assertEqual(row["stock_value"], "50.00")
        self.assertEqual(row["recorded_loss"], "0.00")

        for action, available, credit in [
            ("dispose", 10, 0),
            ("return", 8, 7),
            ("dispose", 6, 0),
        ]:
            payload = dict(
                batch=self.batch.pk,
                quantity=2,
                available=available,
                unit_cost="5",
                action=action,
                credit=credit,
                notes="Confirmed",
            )
            response = self.client.post("/inventory/expired-stock/", payload)
            self.assertEqual(response.status_code, 201, response.data)
        row = self.client.get(url, {"page": 1}).json()["data"][0]
        self.assertEqual(row["stock_value"], "20.00")
        self.assertEqual(row["recorded_loss"], "23.00")
        from reports.services.services import ProfitLossService

        overall = ProfitLossService.get_report(
            self.source.retailer, self.source, include_profit=True
        )["overall"]
        self.assertEqual(overall["stock_losses"], 23)
        self.assertEqual(overall["profit"], -23)
        StockBatch.objects.update(available_qty=0, quantity=0)
        self.assertEqual(self.client.get(url).data["data"], [])

    def test_expired_disposal(self):
        url = "/inventory/expired-stock/"
        payload = dict(
            batch=self.batch.pk,
            quantity=3,
            available=10,
            unit_cost="5",
            action="dispose",
            notes="Confirmed",
        )
        self.assertEqual(self.client.post(url, payload).status_code, 400)
        self.assertEqual(self.client.get(url, {"section": 90}).data["count"], 1)
        StockBatch.objects.update(expiry_date=timezone.localdate() - timedelta(days=1))
        self.assertEqual(self.client.get(url).data["count"], 1)
        self.assertEqual(
            self.client.post(url, {**payload, "quantity": 11}).status_code, 400
        )
        self.assertEqual(
            self.client.post(url, {**payload, "unit_cost": "4"}).status_code, 400
        )
        legacy = dict(self.fields, issue_type="EXPIRY", quantity=3, unit_price="5")
        self.assertEqual(
            self.client.post("/inventory/expiry-damage/", legacy).status_code, 400
        )
        self.assertEqual(
            self.client.post(url, {**payload, "action": "return"}).status_code, 400
        )
        response = self.client.post(url, payload)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["loss"], 15)
        loss_id = response.data["reference"].split("-")[1]
        loss_url = f"/inventory/expiry-damage/{loss_id}/"
        self.assertEqual(self.client.patch(loss_url, {"quantity": 1}).status_code, 400)
        self.assertEqual(self.client.delete(loss_url).status_code, 400)
        self.assertEqual(self.client.post(url, payload).status_code, 400)
        self.batch.refresh_from_db()
        self.assertEqual((self.batch.quantity, self.batch.available_qty), (7, 7))
        self.assertEqual(
            StockTransaction.objects.get(transaction_type="EXPIRY").items.get().qty, 3
        )
        self.assertEqual(self.client.get(url, {"section": "history"}).data["count"], 1)
        other = User.objects.create(
            username="other",
            retailer=self.source.retailer,
            role="admin",
            branch=self.target,
        )
        self.client.force_authenticate(other)
        self.assertEqual(self.client.get(url).data["count"], 0)
        self.assertEqual(self.client.get(url, {"section": "history"}).data["count"], 0)
        self.assertEqual(self.client.post(url, payload).status_code, 404)

    def test_combined_loss_history(self):
        StockBatch.objects.update(supplier_id=self.purchase_input()["supplier"])
        data = dict(self.fields, issue_type="DAMAGE", quantity=2, unit_price="5")
        self.assertEqual(
            self.client.post("/inventory/expiry-damage/", data).status_code, 201
        )
        StockBatch.objects.update(expiry_date=timezone.localdate() - timedelta(days=1))
        url = "/inventory/expired-stock/"
        payload = dict(
            batch=self.batch.pk,
            quantity=1,
            available=8,
            unit_cost="5",
            action="dispose",
            notes="Removed",
        )
        self.assertEqual(self.client.post(url, payload).status_code, 201)
        filters = {"section": "history", "search": "Example", "page_size": 1}
        first = self.client.get(url, filters).data
        second = self.client.get(url, {**filters, "page": 2}).data
        self.assertEqual(first["count"], 2)
        self.assertEqual(first["data"][0]["action"], "Disposed")
        self.assertEqual(second["data"][0]["action"], "Damaged")
        self.assertEqual(second["data"][0]["loss"], 10)
        for page in (first, second):
            self.assertEqual(page["data"][0]["supplier"], "Wholesale")
            self.assertEqual(page["data"][0]["user"], "manager")
        damage = self.client.get("/inventory/expiry-damage/").data["results"]
        self.assertEqual(damage[0]["supplier_name"], "Wholesale")
        self.assertEqual(damage[0]["recorded_by"], "manager")

    def test_expired_supplier_return(self):
        url = "/inventory/expired-stock/"
        supplier_id = self.purchase_input()["supplier"]
        StockBatch.objects.update(
            supplier_id=supplier_id,
            expiry_date=timezone.localdate() - timedelta(days=1),
        )
        data = dict(
            batch=self.batch.pk,
            quantity=10,
            available=10,
            unit_cost="5",
            action="return",
            notes="Credit note 21",
        )
        self.assertEqual(self.client.post(url, {**data, "credit": 51}).status_code, 400)
        response = self.client.post(url, {**data, "credit": 40})
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["loss"], 10)
        self.assertEqual(PurchaseReturn.objects.get().adjusted_amount, 40)
        self.assertEqual(self.client.get(url).data["count"], 0)
        self.assertEqual(
            self.client.get(url, {"section": "history"}).data["data"][0]["supplier"],
            "Wholesale",
        )

    def test_expiry_alerts(self):
        from inventory.tasks import check_batch_expiry
        from notifications.models import Notification
        from settings.models import GeneralSetting

        alerts = Notification.objects.filter(
            notification_type__in=["expiry_soon", "expired_product"]
        )
        for days in [90, 60, 30, 7, -1]:
            StockBatch.objects.update(
                expiry_date=timezone.localdate() + timedelta(days=days)
            )
            check_batch_expiry()
            check_batch_expiry()
        self.assertEqual(alerts.count(), 5)
        self.batch.refresh_from_db()
        self.assertTrue(self.batch.is_expired)
        GeneralSetting.objects.update_or_create(
            retailer=self.source.retailer, defaults={"enable_expiry_alert": False}
        )
        alerts.delete()
        check_batch_expiry()
        self.assertFalse(alerts.exists())

    def test_damage(self):
        data = dict(self.fields, issue_type="DAMAGE", quantity=3, unit_price="5")
        response = self.client.post("/inventory/expiry-damage/", data)
        self.assertEqual(response.status_code, 201, response.data)
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.available_qty, 7)

    def test_transaction_retailer_scope(self):
        owner = User.objects.create(
            username="owner", role="superadmin", retailer=self.source.retailer
        )
        other = Retailer.objects.create(
            name="Other", owner_name="B", mobile="9876543214", email="b@example.org"
        )
        other_branch = Branch.objects.create(
            retailer=other, name="Other", phone="9876543215", address="C"
        )
        for branch in [self.source, self.target, other_branch]:
            StockTransaction.objects.create(
                retailer=branch.retailer, branch=branch, transaction_type="OPENING"
            )
        url = "/inventory/stock-transactions/"
        self.assertEqual(self.client.get(url).json()["count"], 1)
        self.client.force_authenticate(owner)
        self.assertEqual(self.client.get(url).json()["count"], 2)

    def test_insufficient_stock_rolls_back(self):
        data = dict(
            self.fields,
            adjustment_type="OUT",
            adjustment_qty=12,
            unit_price="5",
            reason="Count",
        )
        self.assertEqual(
            self.client.post("/inventory/stock-adjustments/", data).status_code, 400
        )
        self.assertEqual(
            self.client.get("/inventory/stock-adjustments/").json()["count"], 0
        )
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.available_qty, 10)

    def test_plan_changes_control_transfers(self):
        for name, limit in [
            ("Trial", 1),
            ("Starter", 1),
            ("Professional", 5),
            ("Enterprise", 0),
        ]:
            with self.subTest(name=name):
                self.plan.name = name
                self.plan.plan_type = name.lower()
                self.plan.max_branches = limit
                self.plan.save()
                access = self.client.get("/inventory/access/").json()
                self.assertEqual(access["plan"], name)
                self.assertIsNone(access["write_error"])
                self.assertEqual(bool(access["transfer_error"]), limit == 1)
                destinations = self.client.get(
                    "/inventory/stock-transfer/destinations/"
                )
                self.assertEqual(destinations.status_code, 403 if limit == 1 else 200)
                if limit == 1:
                    data = dict(
                        self.fields,
                        from_branch=self.source.pk,
                        to_branch=self.target.pk,
                        quantity=1,
                        unit_cost="5",
                    )
                    self.assertEqual(
                        self.client.post(
                            "/inventory/stock-transfer/", data
                        ).status_code,
                        403,
                    )
        self.target.is_active = False
        self.target.save()
        self.assertIn(
            "second branch",
            self.client.get("/inventory/access/").json()["transfer_error"],
        )

    def test_expired_and_suspended_inventories_are_read_only(self):
        today = timezone.localdate()
        for status, start, end in [
            ("suspended", -10, 10),
            ("active", -10, -1),
            ("active", 1, 30),
        ]:
            with self.subTest(status=status, end=end):
                self.subscription.status = status
                self.subscription.start_date = today + timedelta(days=start)
                self.subscription.expiry_date = today + timedelta(days=end)
                self.subscription.save()
                access = self.client.get("/inventory/access/").json()
                self.assertTrue(access["write_error"])
                self.assertTrue(access["transfer_error"])
                self.assertEqual(
                    self.client.get("/inventory/stock-batches/").status_code, 200
                )
                data = dict(
                    self.fields, adjustment_type="IN", adjustment_qty=1, reason="Count"
                )
                self.assertEqual(
                    self.client.post("/inventory/stock-adjustments/", data).status_code,
                    403,
                )

    def test_product_cap_does_not_block_another_batch(self):
        self.plan.max_products = 1
        self.plan.save()
        product = self.batch.product
        response = self.client.post(
            "/masters/products/create/",
            {
                "name": "Extra",
                "category": product.category_id,
            },
        )
        self.assertEqual(response.status_code, 400, response.data)
        self.assertIn("subscription", response.data)
        response = self.client.post(
            "/inventory/stock-batches/",
            {
                "branch": self.source.pk,
                "product": product.pk,
                "quantity": 1,
                "available_qty": 1,
                "batch_no": "A2",
                "expiry_date": self.batch.expiry_date,
                "purchase_price": "5",
                "sale_price": "6",
                "mrp": "7",
            },
        )
        self.assertEqual(response.status_code, 201, response.data)

    def purchase_input(self):
        shop = self.source.retailer
        supplier = Supplier.objects.create(
            retailer=shop, name="Wholesale", phone="9876543200"
        )
        supplier.branches.add(self.source, self.target)
        return {
            "branch": self.source.pk,
            "supplier": supplier.pk,
            "reference_no": "INV-01",
            "payment_method": "UPI",
            "items": [
                {
                    "product": self.batch.product_id,
                    "batch_no": "B1",
                    "qty": 4,
                    "free_qty": 1,
                    "purchase_price": "10.25",
                    "sale_price": "11",
                    "mrp": "12",
                    "expiry_date": str(self.batch.expiry_date),
                }
            ],
        }

    def test_receiving_uses_location_capacity_and_condition(self):
        from racks.models import RackSettings, StorageLocation

        RackSettings.objects.create(
            branch=self.source, enabled=True, require_location_on_receipt=True
        )
        loc = StorageLocation.objects.create(
            branch=self.source, kind="rack", capacity=4, storage="cold"
        )
        data = self.purchase_input()

        def receive():
            return self.client.post("/inventory/purchases/", data, format="json")

        self.assertEqual(receive().status_code, 400)
        data["items"][0]["location"] = loc.pk
        self.assertEqual(receive().status_code, 400)
        data["items"][0]["storage"] = "cold"
        self.assertEqual(receive().status_code, 400)
        self.assertFalse(StockBatch.objects.filter(batch_no="B1").exists())
        loc.capacity = 5
        loc.save()
        response = receive()
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(loc.allocations.get().quantity, 5)

    def test_purchase_and_settlement(self):
        data = self.purchase_input()
        response = self.client.post("/inventory/purchases/", data, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["total_amount"], "41.00")
        self.assertEqual(response.data["items"][0]["batch_no"], "B1")
        data["reference_no"] = " inv - 01 "
        params = {
            "check_invoice": 1,
            "branch": data["branch"],
            "supplier": data["supplier"],
        }
        url = "/inventory/purchases/"
        self.assertEqual(
            self.client.get(url, {**params, "reference_no": "INV-02"}).data, {}
        )
        check = self.client.get(url, {**params, "reference_no": data["reference_no"]})
        self.assertEqual(check.data["code"], "duplicate_reference")
        self.assertIn(response.data["transaction_no"], check.data["detail"])
        self.assertIn("41.00", check.data["detail"])
        for change in (
            {"branch": self.target.pk},
            {"reference_no": "INV-1"},
            {"reference_no": "INV/01"},
        ):
            query = {**params, "reference_no": "INV-01", **change}
            self.assertEqual(self.client.get(url, query).data, {})
        duplicate = self.client.post(url, data, format="json")
        self.assertEqual(duplicate.status_code, 400)
        self.assertEqual(duplicate.data["code"], "duplicate_reference")
        self.assertEqual(StockBatch.objects.get(batch_no="B1").available_qty, 5)
        bill = Payment.objects.get()
        self.assertEqual(bill.reference_no, response.data["transaction_no"])
        self.assertEqual(bill.due_amount, 41)
        url = "/inventory/payment-transactions/"
        for amount, code, due in [(10, 201, 31), (32, 400, 31), (31, 201, 0)]:
            response = self.client.post(
                url, {"payment": bill.pk, "amount": amount, "payment_method": "UPI"}
            )
            self.assertEqual(response.status_code, code, response.data)
            bill.refresh_from_db()
            self.assertEqual(bill.due_amount, due)
        self.assertEqual(bill.status, "PAID")

    def test_return_at_branch_limit(self):
        self.plan.max_branches = 2
        self.plan.save()
        response = self.client.post(
            "/inventory/purchases/", self.purchase_input(), format="json"
        )
        self.assertEqual(response.status_code, 201, response.data)
        batch = StockBatch.objects.get(batch_no="B1")
        payload = {
            "batch": batch.pk,
            "qty": 2,
            "return_condition": "DAMAGED",
            "remarks": "Packaging",
        }
        url = "/inventory/purchase-returns/post/"
        response = self.client.post(url, payload)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["total_amount"], "20.50")
        record = PurchaseReturn.objects.get()
        self.assertEqual(record.status, "COMPLETED")
        item = record.items.get()
        edit = self.client.patch(
            f"/inventory/purchase-return-items/{item.pk}/", {"qty": 1}
        )
        self.assertEqual(edit.status_code, 400, edit.data)
        reopen = self.client.patch(
            f"/inventory/purchase-returns/{record.pk}/", {"status": "DRAFT"}
        )
        self.assertEqual(reopen.status_code, 400, reopen.data)
        self.assertEqual(self.client.post(url, {**payload, "qty": 4}).status_code, 400)
        batch.refresh_from_db()
        self.assertEqual((batch.quantity, batch.available_qty), (3, 3))
        self.assertEqual(PurchaseReturn.objects.count(), 1)
        self.assertEqual(
            StockTransaction.objects.get(transaction_type="PURCHASE_RETURN")
            .items.get()
            .available_after,
            3,
        )

    def test_purchase_branch_and_rollback(self):
        data = self.purchase_input()
        url = "/inventory/purchases/"
        response = self.client.post(
            url, {**data, "branch": self.target.pk}, format="json"
        )
        self.assertEqual(response.status_code, 400)
        data["items"].append({**data["items"][0], "batch_no": "A1"})
        response = self.client.post(url, data, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(StockBatch.objects.filter(batch_no="B1").exists())
        self.assertFalse(Payment.objects.exists())
        self.assertFalse(StockTransaction.objects.exists())
        self.subscription.status = "suspended"
        self.subscription.save()
        self.assertEqual(self.client.post(url, data, format="json").status_code, 403)

    def test_existing_payment_with_opening_amount(self):
        data = self.purchase_input()
        bill = Payment.objects.create(
            retailer=self.source.retailer,
            branch=self.source,
            supplier_id=data["supplier"],
            amount=100,
            paid_amount=40,
            payment_method="CASH",
        )
        response = self.client.post(
            "/inventory/payment-transactions/",
            {
                "payment": bill.pk,
                "amount": "25.50",
                "payment_method": "CASH",
            },
        )
        self.assertEqual(response.status_code, 201, response.data)
        row = self.client.get("/inventory/payments/").data["results"][0]
        history = self.client.get(
            "/inventory/operations/", {"section": "payments"}
        ).data["data"]
        self.assertEqual(len(history), 2)
        self.assertEqual(sum(entry["amount"] for entry in history), 65.5)
        self.assertEqual(row["paid_amount"], "65.50")
        self.assertEqual(row["due_amount"], "34.50")
        self.assertEqual(row["transactions"][0]["amount"], "25.50")
        from inventory.services.payment_transaction_service import (
            reverse_payment_transaction,
        )

        reverse_payment_transaction(response.data["id"])
        bill.refresh_from_db()
        self.assertEqual(bill.paid_amount, 40)

    def sale_input(self):
        customer = Customer.objects.create(
            retailer=self.source.retailer,
            branch=self.source,
            name="Example",
            mobile="9876543216",
        )
        RetailerCustomer.objects.create(
            retailer=self.source.retailer, customer=customer, branch=self.source
        )
        return dict(
            branch=self.source.pk,
            customer=customer.pk,
            discount="2.00",
            paid_amount="5",
            items=[dict(batch=self.batch.pk, qty=4)],
            payment_method="UPI",
        )

    def test_fast_moving_stock_and_supplier_delays(self):
        from inventory.models import PurchaseOrder
        from inventory.services.trade_insights_service import suppliers

        StockBatch.objects.filter(pk=self.batch.pk).update(
            quantity=30, available_qty=30
        )
        body = self.sale_input()
        body["items"][0]["qty"] = 30
        response = self.client.post("/inventory/sales/", body, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        movement = self.client.get("/inventory/operations/", {"section": "slow"})
        self.assertEqual(movement.data["data"][0]["status"], "Fast moving")
        scope = dict(branch=self.source, retailer=self.source.retailer)
        PurchaseOrder.objects.create(
            **scope,
            supplier_id=self.purchase_input()["supplier"],
            product=self.batch.product,
            quantity=1,
            price=5,
            created_by=User.objects.get(username="manager"),
            status="Ordered",
            ordered_at=timezone.now() - timedelta(days=8),
        )
        self.assertEqual(suppliers(scope)[0]["delayed"], 1)

    def test_checkout_retry_and_register(self):
        body = self.sale_input()
        body.update(
            counter="Desk 2", checkout_id="cb98490f-bb85-4656-80c2-84cff057accc"
        )
        first = self.client.post("/inventory/sales/", body, format="json")
        self.assertEqual(first.status_code, 201, first.data)
        retry = self.client.post("/inventory/sales/", body, format="json")
        self.assertEqual(
            retry.data["data"]["invoice_no"], first.data["data"]["invoice_no"]
        )
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.available_qty, 6)
        url = "/inventory/operations/"
        cash = self.client.get(url, {"section": "cash"}).data["cash"]
        self.assertEqual(cash["counters"][0]["counter"], "Desk 2")
        self.assertEqual(cash["collections"], 5)
        payments = self.client.get(url, {"section": "payments"}).data["data"]
        self.assertEqual(payments[0]["bill"], first.data["data"]["invoice_no"])

    def test_scheduled_health(self):
        from unittest.mock import patch
        from inventory.tasks import send_branch_reports

        url = "/inventory/operations/"
        payload = dict(
            branch=self.source.pk, action="schedule", enabled=True, frequency="daily"
        )
        self.assertEqual(self.client.post(url, payload).status_code, 403)
        owner = User.objects.create(
            username="owner", role="superadmin", retailer=self.source.retailer
        )
        self.client.force_authenticate(owner)
        self.assertEqual(self.client.post(url, payload).status_code, 200)
        result = self.client.get(url, {"section": "health", "branch": self.source.pk})
        self.assertIn("profit", result.data["health"])
        with patch(
            "email_config.services.email_service.send_retailer_email", return_value=1
        ) as send:
            send_branch_reports()
            send_branch_reports()
            send.assert_called_once()
            payload["frequency"] = "monthly"
            self.assertEqual(self.client.post(url, payload).status_code, 200)
            send_branch_reports()
            send_branch_reports()
            self.assertEqual(send.call_count, 2)

    def test_daily_gross_profit(self):
        owner = User.objects.create(
            username="owner", role="superadmin", retailer=self.source.retailer
        )
        self.client.force_authenticate(owner)

        def profit():
            return self.client.get("/reports/dashboard/").json()["data"][
                "gross_profit_today"
            ]

        self.client.post("/inventory/sales/", self.sale_input(), format="json")
        sale = Sales.objects.get()
        self.assertEqual(profit(), "2.00")
        payload = dict(
            sales=sale.pk,
            item=sale.items.get().pk,
            qty=2,
            restock=True,
            reason="Unopened",
        )
        self.client.post("/inventory/sales/return/", payload, format="json")
        self.assertEqual(profit(), "1.00")
        self.client.post(
            "/inventory/sales/return/", {**payload, "restock": False}, format="json"
        )
        self.assertEqual(profit(), "-10.00")
        Sales.objects.update(created_at=timezone.now() - timedelta(days=1))
        self.assertEqual(profit(), "-12.00")

    def test_combined_checkout(self):
        url = "/inventory/sales/"
        data = self.sale_input()
        self.client.post(url, data, format="json")
        first = Sales.objects.get()
        dues = [{"invoice_no": first.invoice_no, "outstanding": "17.00"}]
        combined = dict(data, include_dues=dues, paid_amount="40")
        self.assertEqual(
            self.client.post(url, combined, format="json").status_code, 400
        )
        self.assertEqual(Sales.objects.count(), 1)
        combined["paid_amount"] = "25"
        response = self.client.post(url, combined, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        second = response.data["data"]
        self.assertEqual(second["net_amount"], "22.00")
        self.assertEqual(second["combined_paid_at_checkout"], "25.00")
        self.assertEqual(second["previous_dues"][0]["collected"], "17.00")
        self.assertEqual(second["outstanding"], "14.00")
        first.refresh_from_db()
        self.assertEqual(first.outstanding, 0)
        self.assertEqual(Receipt.objects.count(), 3)
        self.assertEqual(sum(row.paid_amount for row in Receipt.objects.all()), 30)
        self.assertEqual(
            self.client.post(url, combined, format="json").status_code, 400
        )

    def test_previous_dues_at_checkout(self):
        url = "/inventory/sales/"
        data = self.sale_input()
        self.assertEqual(self.client.post(url, data, format="json").status_code, 201)
        first = Sales.objects.get()
        params = {"dues_for": data["customer"], "branch": self.source.pk}
        self.assertEqual(
            self.client.get(url, {**params, "branch": self.target.pk}).data["data"], []
        )
        self.assertEqual(
            self.client.get(url, {**params, "dues_for": 999999}).data["data"], []
        )
        self.client.post(
            url + "return/",
            dict(
                sales=first.id,
                item=first.items.get().pk,
                qty=2,
                restock=True,
                reason="Unopened",
            ),
            format="json",
        )
        dues = self.client.get(url, params).data["data"]
        self.assertEqual(
            dues,
            [
                {
                    "invoice_no": first.invoice_no,
                    "created_at": first.created_at.isoformat(),
                    "outstanding": "6.00",
                }
            ],
        )
        second = self.client.post(
            url, {**data, "paid_amount": "22"}, format="json"
        ).data["data"]
        self.assertEqual(second["previous_dues"], dues)
        self.assertEqual(second["net_amount"], "22.00")
        self.client.post(
            url + "collect/",
            dict(sales=first.pk, payment_method="CASH", paid_amount="6"),
        )
        self.assertEqual(self.client.get(url, params).data["data"], [])
        self.assertEqual(Sales.objects.get(pk=second["id"]).previous_dues, dues)

    def test_handwriting_requires_explicit_selection_and_rejects_uncertain_lines(self):
        import json
        from io import BytesIO
        from unittest.mock import patch
        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings
        from PIL import Image

        url = "/inventory/sales/prescription/"
        image = BytesIO()
        Image.new("RGB", (200, 100), "white").save(image, "PNG")

        def scan(vision):
            return self.client.post(
                url,
                {
                    "branch": self.source.pk,
                    "use_vision": vision,
                    "pages": SimpleUploadedFile(
                        "sample.png", image.getvalue(), "image/png"
                    ),
                },
                format="multipart",
            )

        with patch("inventory.services.invoice_ocr_service.urlopen") as send:
            with override_settings(OPENAI_API_KEY=""):
                self.assertFalse(self.client.get(url).data["vision_available"])
                self.assertEqual(scan("true").status_code, 400)
                send.assert_not_called()
            with override_settings(OPENAI_API_KEY="test-only"):
                with patch(
                    "inventory.views.sales_views.read_printed_page",
                    return_value="Sample",
                ):
                    self.assertEqual(scan("false").data["text"], "Sample")
                send.assert_not_called()
                result = {
                    "medicines": [
                        {"label": "Sample 5 mg", "clear": True},
                        {"label": "Guess", "clear": False},
                        {"label": "Sample Qty 4", "clear": True},
                        {"label": "Unknown"},
                    ]
                }
                output = {
                    "output": [
                        {
                            "content": [
                                {"type": "output_text", "text": json.dumps(result)}
                            ]
                        }
                    ]
                }
                send.return_value = BytesIO(json.dumps(output).encode())
                response = scan("true")
                self.assertTrue(response.data["use_vision"])
                self.assertEqual(response.data["text"].splitlines()[0], "Sample 5 mg")
                self.assertEqual(response.data["text"].count("[Unclear"), 3)
                self.assertFalse(json.loads(send.call_args.args[0].data)["store"])
                send.side_effect = TimeoutError()
                self.assertEqual(scan("true").status_code, 400)
        self.assertFalse(Sales.objects.exists())

    def test_phone_handwriting_requires_phone_confirmation(self):
        from unittest.mock import patch
        from django.test import override_settings

        url = "/inventory/sales/prescription-scans/"
        upload = "/inventory/sales/prescription-upload/"
        phone = APIClient()
        with override_settings(
            OPENAI_API_KEY="test-only", INVOICE_UPLOAD_ORIGIN="https://shop.example.org"
        ):
            start = self.client.post(
                url, {"branch": self.source.pk, "use_vision": True}, format="json"
            )
            self.assertTrue(start.data["use_vision"])
            headers = {"HTTP_X_INVOICE_TOKEN": start.data["token"]}
            with patch(
                "inventory.views.sales_views.read_prescription",
                return_value="Sample 5 mg",
            ) as read:
                self.assertEqual(phone.post(upload, **headers).status_code, 400)
                read.assert_not_called()
                headers["HTTP_X_PRESCRIPTION_VISION"] = "confirmed"
                self.assertEqual(phone.post(upload, **headers).status_code, 200)
                read.assert_called_once_with([], True)
            poll = url + str(start.data["id"]) + "/"
            self.assertTrue(self.client.get(poll).data["result"]["use_vision"])

    def test_prescription_phone_handoff(self):
        from unittest.mock import patch
        from django.test import override_settings
        from inventory.models import InvoiceScan, SupplierInvoiceFile

        url = "/inventory/sales/prescription-scans/"
        upload = "/inventory/sales/prescription-upload/"
        phone = APIClient()
        self.assertContains(phone.get(upload), "Upload prescription")
        with override_settings(INVOICE_UPLOAD_ORIGIN="https://shop.example.org"):
            start = self.client.post(url, {"branch": self.source.pk}, format="json")
        self.assertTrue(start.data["qr"])
        poll = url + str(start.data["id"]) + "/"
        self.assertIsNone(self.client.get(poll).data["result"])
        self.assertIn(phone.get(poll).status_code, (401, 403))
        headers = {"HTTP_X_INVOICE_TOKEN": start.data["token"]}
        self.assertEqual(
            phone.post("/inventory/invoice-upload/", **headers).status_code, 403
        )
        with patch(
            "inventory.views.sales_views.read_prescription", return_value="Sample 5 mg"
        ):
            sent = phone.post(upload, **headers)
            self.assertEqual(sent.data, {"success": True})
        self.assertEqual(phone.post(upload, **headers).status_code, 410)
        self.assertNotIn("Sample", str(InvoiceScan.objects.get().result))
        self.assertFalse(SupplierInvoiceFile.objects.exists())
        self.assertEqual(self.client.get(poll).data["result"]["text"], "Sample 5 mg")
        self.assertEqual(self.client.delete(poll).status_code, 204)
        self.assertFalse(InvoiceScan.objects.exists())
        self.assertFalse(Sales.objects.exists())

    def test_prescription_scan_is_read_only_and_branch_scoped(self):
        from io import BytesIO
        from unittest.mock import patch
        from django.core.files.uploadedfile import SimpleUploadedFile
        from PIL import Image

        url = "/inventory/sales/prescription/"
        image = BytesIO()
        Image.new("RGB", (200, 100), "white").save(image, "PNG")

        def scan(content):
            return self.client.post(
                url,
                {
                    "branch": self.source.pk,
                    "pages": SimpleUploadedFile("rx.png", content, "image/png"),
                },
                format="multipart",
            )

        self.assertEqual(scan(b"invalid").status_code, 400)
        forbidden = self.client.post(
            url, {"branch": self.target.pk}, format="multipart"
        )
        self.assertEqual(forbidden.status_code, 403)
        with patch(
            "inventory.views.sales_views.read_printed_page", return_value="Sample 5 mg"
        ) as read:
            result = scan(image.getvalue())
            self.assertEqual(result.status_code, 200, result.data)
            self.assertEqual(result.data["text"], "Sample 5 mg")
            self.assertEqual(result["Cache-Control"], "no-store")
            self.assertIn(
                self.batch.product_id, [row["id"] for row in result.data["products"]]
            )
            read.return_value = "  "
            self.assertEqual(scan(image.getvalue()).status_code, 400)
        self.assertFalse(Sales.objects.exists())
        self.assertFalse(Receipt.objects.exists())
        self.client.force_authenticate(None)
        self.assertIn(scan(image.getvalue()).status_code, (401, 403))

    def exchange_input(self, **sale_changes):
        sale_data = {**self.sale_input(), **sale_changes}
        response = self.client.post("/inventory/sales/", sale_data, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        sale = Sales.objects.get()
        return dict(
            sales=sale.pk,
            item=sale.items.get().pk,
            qty=2,
            reason="Wrong size",
            restock=True,
            payment_method="CASH",
            replacement=dict(product=self.batch.product_id, qty=2),
        )

    def exchange(self, data, expected=200):
        response = self.client.post("/inventory/sales/exchange/", data, format="json")
        self.assertEqual(response.status_code, expected, response.data)
        return response.data

    def test_even_exchange_for_different_product(self):
        data = self.exchange_input(paid_amount=22)
        product = Product.objects.create(
            retailer=self.source.retailer,
            name="Replacement",
            category=self.batch.product.category,
        )
        batch = StockBatch.objects.create(
            retailer=self.source.retailer,
            branch=self.source,
            product=product,
            batch_no="B2",
            expiry_date=self.batch.expiry_date,
            purchase_price=4,
            sale_price=11,
            mrp=12,
            quantity=2,
            available_qty=2,
        )
        data["replacement"] = dict(product=product.pk, qty=1)
        data["review"] = self.exchange(data)["review"]
        result = self.exchange(data, 201)
        self.assertEqual(Receipt.objects.count(), 1)
        batch.refresh_from_db()
        self.batch.refresh_from_db()
        self.assertEqual((batch.available_qty, self.batch.available_qty), (1, 8))
        invoice = self.client.get("/inventory/sales/").data["data"][0]
        self.assertEqual(invoice["invoice_no"], result["replacement_invoice"])
        self.assertEqual(invoice["payment_methods"], ["EXCHANGE"])
        self.assertEqual(invoice["collected_amount"], 0)

    def test_exchange_paid_invoice(self):
        data = self.exchange_input(paid_amount=22)
        review = self.exchange(data)["review"]
        self.assertEqual(review["collect"], "1.00")
        self.assertFalse(Sales.objects.get().sales_returns.exists())
        data["review"] = review
        result = self.exchange(data, 201)
        replacement = Sales.objects.get(pk=result["replacement_sale"])
        self.assertEqual(replacement.outstanding, 0)
        self.assertEqual(
            Receipt.objects.get(reference_no=replacement.invoice_no).paid_amount, 1
        )
        bill = self.client.get(f"/inventory/sales/{replacement.pk}/").data["data"]
        self.assertEqual(bill["exchange"]["credit"], 11)
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.available_qty, 6)
        self.exchange(data, 400)  # The same confirmation cannot be used twice.
        self.assertEqual(Sales.objects.count(), 2)

    def test_exchange_refund_and_walk_in_cash(self):
        from inventory.services.operations_service import cash_summary

        data = self.exchange_input(customer=None, paid_amount=22, payment_method="CASH")
        data["replacement"]["qty"] = 1
        data["review"] = self.exchange(data)["review"]
        self.assertEqual(data["review"]["refund"], "5.00")
        self.exchange(data, 201)
        summary = cash_summary(
            dict(retailer=self.source.retailer, branch=self.source),
            timezone.localdate(),
        )
        self.assertEqual(summary["income"], 22)
        self.assertEqual(summary["refund_total"], 5)

    def test_exchange_reduces_dues_first_and_checks_prices(self):
        data = self.exchange_input()
        data["review"] = self.exchange(data)["review"]
        self.assertEqual(data["review"]["debt_reduction"], "11.00")
        self.assertEqual(data["review"]["collect"], "12.00")
        StockBatch.objects.filter(pk=self.batch.pk).update(sale_price=7)
        self.exchange(data, 400)
        self.assertFalse(Sales.objects.get().sales_returns.exists())
        del data["review"]
        data["review"] = self.exchange(data)["review"]
        self.exchange(data, 201)
        self.assertEqual(Sales.objects.get(pk=data["sales"]).outstanding, 6)

    def test_exchange_failure_rolls_back_return(self):
        from unittest.mock import patch

        data = self.exchange_input()
        data["review"] = self.exchange(data)["review"]
        with patch(
            "inventory.views.sale_settlements_views.create_sale",
            side_effect=ValueError("Out of stock"),
        ):
            self.exchange(data, 400)
        self.assertFalse(Sales.objects.get().sales_returns.exists())
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.available_qty, 6)
        Sales.objects.update(created_at=timezone.now() - timedelta(days=8))
        self.exchange(data, 400)

    def test_sales_return_window(self):
        self.client.post("/inventory/sales/", self.sale_input(), format="json")
        sale = Sales.objects.get()
        payload = dict(
            sales=sale.pk,
            item=sale.items.get().pk,
            qty=1,
            reason="Unopened",
            restock=True,
        )
        picker = "/inventory/sales/?for_return=true"
        url = "/inventory/sales/return/"
        now = timezone.now()
        Sales.objects.filter(pk=sale.pk).update(created_at=now - timedelta(days=8))
        self.assertEqual(self.client.get(picker).data["data"], [])
        self.assertEqual(
            self.client.get("/inventory/sales/").data["data"][0]["id"], sale.pk
        )
        for path in [url, "/inventory/sales-return/"]:
            response = self.client.post(path, payload, format="json")
            self.assertEqual(response.status_code, 400, response.data)
            self.assertIn("7 days", str(response.data))
        self.assertEqual(StockTransaction.objects.count(), 1)
        Sales.objects.filter(pk=sale.pk).update(created_at=now - timedelta(days=7))
        self.assertEqual(self.client.get(picker).data["data"][0]["id"], sale.pk)
        response = self.client.post(url, payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)

    def test_checkout_return_and_collection(self):
        self.plan.max_branches = 2
        self.plan.save()
        response = self.client.post(
            "/inventory/sales/", self.sale_input(), format="json"
        )
        self.assertEqual(response.status_code, 201, response.data)
        sale = Sales.objects.get()
        self.assertEqual(sale.net_amount, 22)
        self.assertEqual(Receipt.objects.get().paid_amount, 5)
        receipts = self.client.get("/inventory/receipts/").data
        rows = receipts["results"] if isinstance(receipts, dict) else receipts
        self.assertEqual(rows[0]["sale_id"], sale.pk)
        self.assertEqual(sale.outstanding, 17)
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.available_qty, 6)
        self.assertEqual(StockTransaction.objects.get().transaction_type, "SALE")
        payload = dict(
            sales=sale.id,
            item=sale.items.get().pk,
            qty=2,
            restock=True,
            reason="Unopened",
        )
        url = "/inventory/sales/return/"
        response = self.client.post(url, payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(sale.outstanding, 6)
        products = self.client.get("/reports/dashboard/").json()["data"]["top_products"]
        self.assertEqual(products[0]["units"], 2)
        report = self.client.get("/reports/sales/").data["data"]
        self.assertEqual(report["summary"]["total_due"], "6.00")
        self.assertEqual(report["data"][0]["due_amount"], "6.00")
        self.assertEqual(
            self.client.post(url, {**payload, "qty": 3}, format="json").status_code, 400
        )
        collect = "/inventory/sales/collect/"
        payment = dict(sales=sale.id, payment_method="CASH", paid_amount="7")
        self.assertEqual(self.client.post(collect, payment).status_code, 400)
        self.assertEqual(
            self.client.post(collect, {**payment, "paid_amount": "6"}).status_code, 201
        )
        sale.refresh_from_db()
        self.assertEqual(sale.outstanding, 0)
        response = self.client.post(url, {**payload, "restock": False}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["refund_amount"], "11.00")
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.available_qty, 8)
        self.assertEqual(Receipt.objects.count(), 2)
        listed = self.client.get("/inventory/sales/").data["data"][0]
        self.assertCountEqual(listed["payment_methods"], ["UPI", "CASH"])
        self.assertEqual(
            self.client.get("/inventory/sales/").data["data"][0]["balance_status"],
            "PAID",
        )
        for path in ["receipts", "sales-return"]:
            self.assertEqual(self.client.get(f"/inventory/{path}/").status_code, 200)

    def test_checkout_invalid_items_and_subscription(self):
        data = self.sale_input()
        for changes in [
            {"items": data["items"] * 2},
            {"paid_amount": 99},
            {"customer": None},
            {"items": [{"batch": self.batch.pk, "qty": 11}]},
            {"customer": 999999},
        ]:
            response = self.client.post(
                "/inventory/sales/", {**data, **changes}, format="json"
            )
            self.assertEqual(response.status_code, 400, response.data)
        self.subscription.status = "suspended"
        self.subscription.save()
        self.assertEqual(
            self.client.post("/inventory/sales/", data, format="json").status_code, 403
        )
        self.assertFalse(Sales.objects.exists())
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.available_qty, 10)

    def test_multi_batch_walk_in(self):
        data = self.sale_input()
        second = StockBatch.objects.create(
            retailer=self.source.retailer,
            branch=self.source,
            product=self.batch.product,
            batch_no="B",
            expiry_date=self.batch.expiry_date,
            purchase_price=4,
            sale_price=6,
            mrp=7,
            quantity=4,
            available_qty=4,
        )
        data["items"].append(dict(batch=second.pk, qty=1))
        data.update(customer=None, paid_amount=28)
        response = self.client.post("/inventory/sales/", data, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(Sales.objects.get().paid_amount, 28)
        self.assertEqual(StockTransaction.objects.get().items.count(), 2)

    def test_expired_stock_and_cross_branch_collection(self):
        data = self.sale_input()
        self.batch.expiry_date = timezone.localdate() - timedelta(days=1)
        self.batch.save()
        response = self.client.post("/inventory/sales/", data, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Sales.objects.exists())
        other = Sales.objects.create(
            retailer=self.target.retailer,
            branch=self.target,
            total_amount=50,
            status="COMPLETED",
            customer_id=data["customer"],
        )
        response = self.client.post(
            "/inventory/sales/collect/",
            {
                "sales": other.id,
                "paid_amount": 20,
                "payment_method": "CASH",
            },
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Receipt.objects.exists())

    def test_fefo_uses_expiry_order_across_prices_and_skips_expired_stock(self):
        def add(number, expiry, quantity, price):
            return StockBatch.objects.create(
                retailer=self.source.retailer,
                branch=self.source,
                product=self.batch.product,
                batch_no=number,
                quantity=quantity,
                available_qty=quantity,
                sale_price=price,
                purchase_price=4,
                mrp=12,
                expiry_date=timezone.localdate() + timedelta(days=expiry),
            )

        expired = add("Expired", -1, 20, 5)
        StockBatch.objects.filter(pk=expired.pk).update(
            created_at=timezone.now() - timedelta(days=2)
        )
        newer = add("New", 7, 4, 9)
        self.batch.reserved_qty = 2
        self.batch.available_qty = 8
        self.batch.save()
        data = self.sale_input()
        data.update(
            discount=0,
            paid_amount=72,
            items=[
                {
                    "product": self.batch.product_id,
                    "qty": 10,
                    "expected": [
                        {"batch": newer.pk, "qty": 4, "sale_price": "9.00"},
                        {"batch": self.batch.pk, "qty": 6, "sale_price": "6.00"},
                    ],
                }
            ],
        )
        response = self.client.post("/inventory/sales/", data, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(Sales.objects.get().net_amount, 72)
        for batch, expected in [(self.batch, 2), (expired, 20), (newer, 0)]:
            batch.refresh_from_db()
            self.assertEqual(batch.available_qty, expected)
        self.assertEqual(self.batch.quantity, 4)

    def test_fefo_rejects_changed_prices_and_unavailable_units(self):
        data = self.sale_input()
        item = {"product": self.batch.product_id, "qty": 2}
        stale = [{"batch": self.batch.pk, "qty": 2, "sale_price": "5.00"}]
        for lines in [
            [{**item, "expected": stale}],
            [{**item, "qty": 11}],
            [item, item],
        ]:
            result = self.client.post(
                "/inventory/sales/", {**data, "items": lines}, format="json"
            )
            self.assertEqual(result.status_code, 400, result.data)
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.available_qty, 10)
        self.assertFalse(Sales.objects.exists())

    def test_reviewed_pack_invoice(self):
        data = self.purchase_input()
        data.update(
            invoice_date=str(timezone.localdate()), bill_total="41.00", reviewed=False
        )
        data["items"][0].update(loose_sale_allowed=True, units_per_pack=3)
        url = "/inventory/purchases/"
        self.assertEqual(self.client.post(url, data, format="json").status_code, 400)
        data.update(reviewed=True, bill_total="50")
        self.assertEqual(self.client.post(url, data, format="json").status_code, 400)
        self.assertFalse(StockBatch.objects.filter(batch_no="B1").exists())
        data.update(bill_total="41")
        response = self.client.post(url, data, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        batch = StockBatch.objects.get(batch_no="B1")
        self.assertEqual(batch.available_qty, 15)
        self.assertTrue(batch.loose_sale_allowed)
        from inventory.services.sales_service import allocate_fefo

        parts, _ = allocate_fefo(
            self.source.retailer,
            self.source,
            [
                {"product": batch.product_id, "qty": 1, "loose_sale_allowed": True},
                {"product": batch.product_id, "qty": 1},
            ],
        )
        self.assertEqual([part["batch"] for part in parts], [batch.pk, self.batch.pk])
        self.assertEqual(str(batch.sale_price), "3.66")
        self.assertEqual(response.data["total_amount"], "41.00")
        self.assertEqual(response.data["items"][0]["total_amount"], "41.00")
        data["reference_no"] = "INV-02"
        data["items"][0]["loose_sale_allowed"] = False
        self.assertEqual(self.client.post(url, data, format="json").status_code, 400)

    def test_phone_qr_allows_only_explicit_private_http_in_debug(self):
        from django.test import RequestFactory, override_settings
        from inventory.views.purchases_views import phone_upload_origin

        request = RequestFactory().get("/", HTTP_HOST="192.168.1.15:8002")
        origin = "http://192.168.1.15:8002"
        with override_settings(DEBUG=True, INVOICE_UPLOAD_ORIGIN=origin):
            self.assertEqual(phone_upload_origin(request), origin)
            result = self.client.post(
                "/inventory/invoice-scans/", {"branch": self.source.pk}
            )
            self.assertTrue(result.data["qr"])
            self.assertTrue(result.data["local_http"])
        with override_settings(DEBUG=False, INVOICE_UPLOAD_ORIGIN=origin):
            self.assertIsNone(phone_upload_origin(request))
        for invalid in (
            "http://127.0.0.1:8002",
            "http://example.org",
            "http://8.8.8.8",
            "",
        ):
            with override_settings(DEBUG=True, INVOICE_UPLOAD_ORIGIN=invalid):
                self.assertIsNone(phone_upload_origin(request))

    def test_scanner_without_cloud_credentials(self):
        from django.test import override_settings

        url = "/inventory/invoice-scans/"
        with override_settings(OPENAI_API_KEY=""):
            self.assertFalse(self.client.get(url).data["vision_available"])
            start = self.client.post(
                url, {"branch": self.source.pk, "use_vision": True}, format="json"
            )
            self.assertEqual(start.status_code, 200)
            self.assertFalse(start.data["use_vision"])
            poll = self.client.get(f"{url}{start.data['id']}/")
            self.assertEqual(poll.status_code, 200)
            self.assertEqual(poll.data, {"result": None, "processing": False})
        with override_settings(OPENAI_API_KEY="test-only"):
            self.assertTrue(self.client.get(url).data["vision_available"])

    def test_phone_handoff_is_private_and_single_use(self):
        from unittest.mock import patch
        from django.test import override_settings
        from django.core.files.uploadedfile import SimpleUploadedFile

        url = "/inventory/invoice-scans/"
        with override_settings(INVOICE_UPLOAD_ORIGIN="https://shop.example.org"):
            start = self.client.post(url, {"branch": self.source.pk}, format="json")
        self.assertEqual(start.status_code, 200, start.data)
        self.assertTrue(start.data["qr"])
        poll = f"{url}{start.data['id']}/"
        upload = "/inventory/invoice-upload/"
        phone = APIClient()
        self.assertEqual(phone.get(upload).status_code, 200)
        self.assertNotEqual(phone.get(poll).status_code, 200)
        self.assertEqual(phone.post(upload).status_code, 403)
        self.assertEqual(
            self.client.post(url, {"branch": self.target.pk}).status_code, 404
        )
        headers = {"HTTP_X_INVOICE_TOKEN": start.data["token"]}
        from inventory.invoice_jobs import process_invoice

        with patch(
            "inventory.views.purchases_views.enqueue_invoice"
        ) as enqueue, self.captureOnCommitCallbacks(execute=True):
            result = phone.post(
                upload, {"pages": SimpleUploadedFile("bill.jpg", b"test")}, **headers
            )
        self.assertEqual(result.status_code, 202)
        enqueue.assert_called_once_with(str(start.data["id"]))
        self.assertEqual(
            self.client.get(poll).data, {"result": None, "processing": True}
        )
        with patch(
            "inventory.invoice_jobs.extract_invoice",
            return_value={"items": [{"name": "DRESIN OINT"}]},
        ) as extract:
            process_invoice.run(str(start.data["id"]))
            process_invoice.run(str(start.data["id"]))
            extract.assert_called_once()
        self.assertNotIn("items", result.data)
        self.assertEqual(phone.post(upload, **headers).status_code, 410)
        self.assertEqual(
            self.client.get(poll).data["result"]["items"][0]["name"], "DRESIN OINT"
        )
        self.assertFalse(
            StockTransaction.objects.filter(transaction_type="PURCHASE").exists()
        )

    def test_supplier_invoice_columns(self):
        from inventory.services.invoice_ocr_service import (
            invoice_date,
            parse_supplier_text,
        )

        result = parse_supplier_text("""SAANVI PHARMACEUTICALS
INV.No : SP/58 Date : 06-04-2026
1 300490 DRESIN OINT 10gm AB16 08-27 6 144.38 110.00 660.00 3.0 5
OLD MRP : 131.60
10 300490 BETADINE POWDER 10gm GP08925 11-28 1 178.00 135.62 135.62 3.0 5
Basic Amt    Discount   Bill Total

3071.21  92.14  3128.00""")
        self.assertEqual(result["bill_total"], "3128.00")
        phone = parse_supplier_text("Phone No. : 9876543210")
        self.assertEqual(phone["supplier_phone"], "9876543210")
        self.assertEqual(result["reference_no"], "SP/58")
        self.assertEqual(len(result["items"]), 2)
        self.assertEqual(result["items"][0]["batch_no"], "AB16")
        self.assertEqual(invoice_date("02-28", expiry=True), "2028-02-29")

    def test_vision_transcription_and_local_fallback(self):
        import json
        from io import BytesIO
        from unittest.mock import patch
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile
        from inventory.services.invoice_ocr_service import extract_invoice

        image = BytesIO()
        Image.new("RGB", (200, 100), "white").save(image, "JPEG")
        upload = SimpleUploadedFile("invoice.jpg", image.getvalue())
        invoice = {
            "reference_no": "SP/58",
            "items": [{"name": "DRESIN OINT", "expiry_date": "08-27"}],
        }
        output = {
            "output": [
                {"content": [{"type": "output_text", "text": json.dumps(invoice)}]}
            ]
        }
        with patch("inventory.services.invoice_ocr_service.urlopen") as send:
            send.return_value = BytesIO(json.dumps(output).encode())
            result = extract_invoice([upload], True)
            self.assertEqual(result["items"][0]["expiry_date"], "2027-08-31")
            self.assertFalse(json.loads(send.call_args.args[0].data)["store"])
            send.side_effect = OSError("offline")
            with patch(
                "inventory.services.invoice_ocr_service.read_text",
                return_value="INV.No : SP/58",
            ):
                fallback = extract_invoice(
                    [SimpleUploadedFile("invoice.jpg", image.getvalue())], True
                )
                self.assertEqual(fallback["reference_no"], "SP/58")
                self.assertTrue(fallback["warning"])

    def test_supplier_originals_follow_only_a_confirmed_purchase(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from unittest.mock import patch
        from inventory.models import SupplierInvoiceFile

        purchase = self.purchase_input()
        start = self.client.post(
            "/inventory/invoice-scans/", {"branch": self.source.pk}, format="json"
        )
        pages = [
            SimpleUploadedFile("front.jpg", b"front"),
            SimpleUploadedFile("back.jpg", b"back"),
        ]
        from inventory.invoice_jobs import process_invoice

        with patch(
            "inventory.invoice_jobs.extract_invoice", return_value={"items": []}
        ), patch(
            "inventory.views.purchases_views.enqueue_invoice",
            side_effect=process_invoice.run,
        ), self.captureOnCommitCallbacks(
            execute=True
        ):
            upload = APIClient().post(
                "/inventory/invoice-upload/",
                {"token": start.data["token"], "pages": pages},
            )
        self.assertEqual(upload.status_code, 202)
        supplier_url = f"/inventory/suppliers/{purchase['supplier']}/invoices/"
        self.assertEqual(self.client.get(supplier_url).data, [])
        purchase.update(
            invoice_scan=str(start.data["id"]),
            reviewed=True,
            invoice_date=str(timezone.localdate()),
            bill_total="99",
        )
        self.assertEqual(
            self.client.post(
                "/inventory/purchases/", purchase, format="json"
            ).status_code,
            400,
        )
        self.assertEqual(
            SupplierInvoiceFile.objects.filter(scan_id=start.data["id"]).count(), 2
        )
        purchase["bill_total"] = "41.00"
        posted = self.client.post("/inventory/purchases/", purchase, format="json")
        self.assertEqual(posted.status_code, 201, posted.data)
        invoice = self.client.get(supplier_url).data[0]
        self.assertEqual(invoice["reference"], purchase["reference_no"])
        self.assertEqual(
            [file["name"] for file in invoice["files"]], ["front.jpg", "back.jpg"]
        )
        file_url = f"{supplier_url}{invoice['files'][0]['id']}/"
        self.assertEqual(
            b"".join(self.client.get(file_url).streaming_content), b"front"
        )
        purchase["reference_no"] = "REPLAY"
        self.assertEqual(
            self.client.post(
                "/inventory/purchases/", purchase, format="json"
            ).status_code,
            400,
        )
        self.client.force_authenticate(
            User.objects.create(
                username="other_branch",
                role="admin",
                retailer=self.source.retailer,
                branch=self.target,
            )
        )
        self.assertEqual(self.client.get(supplier_url).data, [])
        self.assertEqual(self.client.get(file_url).status_code, 404)
        self.client.force_authenticate(
            User.objects.create(
                username="owner",
                role="superadmin",
                retailer=self.source.retailer,
            )
        )
        self.assertEqual(self.client.get(file_url).status_code, 200)

    def test_review_recovers_rows_with_unreadable_serial_numbers(self):
        from inventory.models import InvoiceScan

        scan = InvoiceScan.objects.create(
            requested_by=User.objects.get(username="manager"),
            branch=self.source,
            expires_at=timezone.now() + timedelta(minutes=30),
            claimed=True,
            result={
                "items": [],
                "text": (
                    "$S 300430 SAMPLE LOTION 15 ML AJ1735062 01-27 1 83.10 63.31 63.31 3.0 5\n"
                    "OLD MRP : 131.60\n"
                    "€ 300420 SAMPLE POWDER 10GM RA139 08-27 1 107.15 81.64 $1.64 359° 5"
                ),
            },
        )
        response = self.client.get(f"/inventory/invoice-scans/{scan.pk}/")
        result = response.data["result"]
        self.assertNotIn("products", result)
        review = self.client.get(f"/inventory/invoice-scans/{scan.pk}/?review=1").data[
            "result"
        ]
        self.assertEqual(review["branch_name"], self.source.name)
        self.assertEqual(
            [row["id"] for row in review["products"]], [self.batch.product_id]
        )
        self.assertEqual(result["branch"], self.source.pk)
        self.assertEqual(len(result["items"]), 2)
        self.assertEqual(result["items"][0]["expiry_date"], "2027-01-31")
        self.assertEqual(result["items"][1]["discount"], "")
        self.assertEqual(result["items"][1]["gst"], "5")
        self.assertEqual(result["items"][1]["amount"], "")

    def test_scanned_purchase_creates_masters_before_stock_and_rolls_back_on_error(
        self,
    ):
        from inventory.models import InvoiceScan, SupplierInvoiceFile

        scan = InvoiceScan.objects.create(
            requested_by=User.objects.get(username="manager"),
            branch=self.source,
            expires_at=timezone.now() + timedelta(minutes=30),
            claimed=True,
            result={"items": [], "invoice_number": "INV-ABC123"},
        )
        SupplierInvoiceFile.objects.create(
            scan=scan, filename="invoice.jpg", content=b"sample"
        )
        product = self.batch.product
        line = {
            "new_product": {
                "name": "New ointment",
                "category": product.category_id,
                "prescription_required": True,
            },
            "batch_no": "B20",
            "expiry_date": str(self.batch.expiry_date),
            "qty": 2,
            "purchase_price": "10",
            "sale_price": "12",
            "mrp": "15",
        }
        data = {
            "branch": self.source.pk,
            "invoice_scan": str(scan.pk),
            "reviewed": True,
            "invoice_date": str(timezone.localdate()),
            "payment_method": "CASH",
            "new_supplier": {"name": "New supplier", "phone": "9876543214"},
            "items": [line, {**line, "batch_no": "B21"}],
            "bill_total": "999",
        }
        url = "/inventory/purchases/"
        failed = self.client.post(url, data, format="json")
        self.assertEqual(failed.status_code, 400, failed.data)
        self.assertFalse(Supplier.objects.filter(name__iexact="New supplier").exists())
        self.assertFalse(Product.objects.filter(name="New ointment").exists())
        data["bill_total"] = "40"
        posted = self.client.post(url, data, format="json")
        self.assertEqual(posted.status_code, 201, posted.data)
        self.assertEqual(posted.data["reference_no"], "INV-ABC123")
        check = self.client.get(
            url,
            {
                "check_invoice": 1,
                "branch": self.source.pk,
                "invoice_number": "INV-ABC123",
            },
        )
        self.assertEqual(check.data["code"], "duplicate_file")
        supplier = Supplier.objects.get(name="New Supplier")
        self.assertTrue(supplier.branches.filter(pk=self.source.pk).exists())
        new_product = Product.objects.get(name="New ointment")
        self.assertTrue(new_product.prescription_required)
        self.assertEqual(
            StockBatch.objects.filter(supplier=supplier, product=new_product).count(), 2
        )
        self.assertEqual(SupplierInvoiceFile.objects.get().purchase.supplier, supplier)

    def test_stock_in_product_options_and_master_creation(self):
        product = self.batch.product
        other = Retailer.objects.create(
            name="Elsewhere", email="elsewhere@example.org", mobile="9876543290"
        )
        Category.objects.create(retailer=other, name="Other category")
        choices = self.client.get("/inventory/purchases/?product_options=1")
        self.assertEqual(choices.status_code, 200)
        self.assertEqual(
            [row["id"] for row in choices.data["categories"]], [product.category_id]
        )
        created = self.client.post(
            "/masters/products/create/",
            {
                "name": "Scanned ointment",
                "category": product.category_id,
                "strength": "2%",
                "prescription_required": True,
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201, created.data)
        product_id = created.data["data"]["id"]
        self.assertFalse(StockBatch.objects.filter(product_id=product_id).exists())
        purchase = self.purchase_input()
        purchase["items"][0]["product"] = product_id
        response = self.client.post("/inventory/purchases/", purchase, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(StockBatch.objects.get(batch_no="B1").product_id, product_id)

    def test_checkout_saves_mobile_once_and_reuses_customer(self):
        data = self.sale_input()
        data.pop("customer")
        data.update(
            customer_mobile="9876543222", customer_name="Riya", paid_amount="22"
        )
        for name in ["Riya", "Changed"]:
            data["customer_name"] = name
            response = self.client.post("/inventory/sales/", data, format="json")
            self.assertEqual(response.status_code, 201, response.data)
            self.assertEqual(response.data["customer_created"], name == "Riya")
        customer = Customer.objects.get(
            retailer=self.source.retailer, mobile="9876543222"
        )
        self.assertEqual(customer.name, "Riya")
        self.assertEqual(Sales.objects.filter(customer=customer).count(), 2)
        self.assertEqual(customer.retailer_links.get().branch, self.source)

    def test_mobile_only_checkout_and_rollback(self):
        data = self.sale_input()
        data.pop("customer")
        data.update(customer_mobile="9876543223", paid_amount="22")
        data["items"][0]["qty"] = 99
        response = self.client.post("/inventory/sales/", data, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Customer.objects.filter(mobile="9876543223").exists())
        data["items"][0]["qty"] = 4
        response = self.client.post("/inventory/sales/", data, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(Sales.objects.get().customer.name, "Customer 3223")

    def test_checkout_rejects_invalid_or_other_branch_mobile(self):
        data = self.sale_input()
        data.pop("customer")
        RetailerCustomer.objects.update(branch=self.target)
        for mobile in ["1234", "9876543216"]:
            data["customer_mobile"] = mobile
            response = self.client.post("/inventory/sales/", data, format="json")
            self.assertEqual(response.status_code, 400)
        self.assertFalse(Sales.objects.exists())

    def test_bill_details_use_sale_branch_and_customer(self):
        shop = self.source.retailer
        shop.logo = "retailer_logos/store.png"
        shop.address = "Store address"
        shop.save()
        response = self.client.post(
            "/inventory/sales/", self.sale_input(), format="json"
        )
        self.assertEqual(response.status_code, 201, response.data)
        sale = Sales.objects.get()
        detail = self.client.get(f"/inventory/sales/{sale.pk}/")
        self.assertEqual(detail.status_code, 200)
        bill = detail.data["data"]
        self.assertTrue(bill["retailer_logo"].endswith("retailer_logos/store.png"))
        self.assertEqual(bill["retailer_address"], shop.address)
        self.assertEqual(bill["branch_address"], self.source.address)
        self.assertEqual(bill["customer_mobile"], "9876543216")
        self.assertEqual(bill["customer_name"], "Example")
        self.assertEqual(bill["payment_methods"], ["UPI"])
        self.assertEqual(bill["discount"], "2.00")
        self.assertEqual(bill["items"][0]["expiry_date"], self.batch.expiry_date)
        self.assertNotIn(
            "customer_mobile", self.client.get("/inventory/sales/").data["data"][0]
        )

    def test_walk_in_bill_has_no_customer_mobile(self):
        data = self.sale_input()
        data.update(customer=None, paid_amount="22")
        response = self.client.post("/inventory/sales/", data, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        bill = self.client.get(f"/inventory/sales/{Sales.objects.get().pk}/").data[
            "data"
        ]
        self.assertIsNone(bill["customer_mobile"])
        self.assertEqual(bill["payment_methods"], ["UPI"])

    def test_scan_preserves_individually_readable_percentages(self):
        from inventory.services.invoice_ocr_service import parse_supplier_text

        row = "6 300420 SAMPLE POWDER 10GM RA139 08-27 1 107.15 81.64 81.64 "
        for text, discount, gst in [
            ("Misco 5", "", "5"),
            ("359° 5", "", "5"),
            ("3.0% 5%", "3.0", "5"),
            ("0 5x", "0", ""),
            ("Face aS", "", ""),
            ("3.0", "", ""),
        ]:
            item = parse_supplier_text(row + text)["items"][0]
            self.assertEqual((item["discount"], item["gst"]), (discount, gst))

    def test_restock_preserves_existing_manufacture_date(self):
        data = self.purchase_input()
        self.batch.supplier_id = data["supplier"]
        self.batch.manufacture_date = timezone.localdate() - timedelta(days=30)
        self.batch.save()
        data["items"][0]["batch_no"] = self.batch.batch_no
        response = self.client.post("/inventory/purchases/", data, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        updated = StockBatch.objects.get(pk=self.batch.pk)
        self.assertEqual(updated.manufacture_date, self.batch.manufacture_date)
        self.assertEqual(updated.available_qty, 15)

    def test_credit_limit_includes_unpaid_invoices(self):
        data = self.sale_input()
        Customer.objects.filter(pk=data["customer"]).update(credit_limit=17)
        url = "/inventory/sales/"
        self.assertEqual(self.client.post(url, data, format="json").status_code, 201)
        blocked = self.client.post(url, data, format="json")
        self.assertEqual(blocked.status_code, 400)
        self.assertIn("Credit limit", str(blocked.data))
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.available_qty, 6)
        data["paid_amount"] = "22"
        self.assertEqual(self.client.post(url, data, format="json").status_code, 201)

    def test_operations_expiry_movement_and_count(self):
        url = "/inventory/operations/"
        self.assertEqual(
            self.client.get(url, {"branch": self.target.pk}).status_code, 403
        )
        for days, band in [(0, 30), (30, 30), (31, 60), (61, 90)]:
            StockBatch.objects.update(
                expiry_date=timezone.localdate() + timedelta(days=days)
            )
            self.assertEqual(
                self.client.get(url).data["data"][0]["alert"], f"{band} days"
            )
        self.assertEqual(self.client.get(url, {"window": "30 days"}).data["count"], 0)
        self.assertEqual(
            self.client.get(url, {"window": "90 days", "search": "A1"}).data["count"], 1
        )
        StockBatch.objects.update(created_at=timezone.now() - timedelta(days=95))
        self.assertEqual(
            self.client.get(url, {"section": "slow"}).data["data"][0]["status"],
            "Dead stock",
        )
        data = dict(
            action="count", id=self.batch.pk, expected=10, available=10, counted=6
        )
        response = self.client.post(url, data)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(self.client.post(url, data).status_code, 400)
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.available_qty, 6)
        self.assertEqual(
            self.client.get(url, {"section": "history"}).data["data"][0]["difference"],
            -4,
        )

    def test_cash_day_counts_cash_once_and_freezes_close(self):
        url = "/inventory/operations/"
        today = timezone.localdate()
        self.assertEqual(
            self.client.post(
                url, dict(action="open", amount=100, date=today)
            ).status_code,
            200,
        )
        sale = self.sale_input()
        sale["payment_method"] = "CASH"
        self.assertEqual(
            self.client.post("/inventory/sales/", sale, format="json").status_code, 201
        )
        close = dict(action="close", amount=104, date=today)
        self.assertEqual(self.client.post(url, close).status_code, 200)
        self.assertEqual(self.client.post(url, close).status_code, 400)
        response = self.client.get(url, {"section": "cash"}).data
        self.assertEqual(response["data"][0]["difference"], -1)
        self.assertEqual(response["cash"]["expected"], 105)

    def test_orders_and_due_reminders(self):
        from inventory.tasks import daily_branch_checks
        from notifications.models import Notification

        url = "/inventory/operations/"
        data = self.purchase_input()
        data["due_date"] = str(timezone.localdate())
        self.assertEqual(
            self.client.post("/inventory/purchases/", data, format="json").status_code,
            201,
        )
        self.assertEqual(
            self.client.get(url, {"section": "dues"}).data["data"][0]["status"],
            "Due today",
        )
        self.assertEqual(
            self.client.get(url, {"section": "prices"}).data["data"][0]["price"], 10.25
        )
        StockBatch.objects.filter(pk=self.batch.pk).update(available_qty=0, quantity=0)
        self.assertEqual(self.client.post(url, {"action": "enable"}).status_code, 200)
        daily_branch_checks()
        daily_branch_checks()
        self.assertEqual(
            Notification.objects.filter(title="Supplier payment due today").count(), 1
        )
        self.client.post(url, {"action": "generate"})
        orders = self.client.get(url, {"section": "orders"}).data["data"]
        self.assertEqual(len(orders), 1)
        self.assertEqual(orders[0]["quantity"], 25)
