import json
from pathlib import Path
from types import SimpleNamespace

from django.test import TestCase
from rest_framework.test import APIClient


class SidebarTests(TestCase):
    def test_role_is_derived_from_authenticated_user(self):
        client = APIClient()
        url = "/auth/sidebar/"
        self.assertEqual(client.get(url).status_code, 401)
        for role in (
            "admin",
            "superadmin",
            "cashier",
            "staff",
            "pharmacist",
            "store_manager",
            "platform_owner",
        ):
            client.force_authenticate(
                SimpleNamespace(
                    pk=731,
                    role=role,
                    is_authenticated=True,
                    is_superuser=role == "platform_owner",
                )
            )
            response = client.get(url, {"role": "platform_owner"})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.data["role"], role)
            ids = [item["id"] for item in response.data["data"]]
            self.assertIn("dashboard", ids)
            self.assertEqual("retailer-management" in ids, role == "platform_owner")
            if role in ("admin", "superadmin"):
                menu = next(
                    item
                    for item in response.data["data"]
                    if item["id"] == "notifications"
                )
                self.assertEqual(
                    [link["path"] for link in menu["children"]],
                    [
                        "/notifications",
                        "/notifications/snoozed",
                        "/account/notifications",
                    ],
                )

    def test_all_roles_keep_the_original_sidebar(self):
        from .services import sidebar_for_role

        expected = json.loads(Path(__file__).with_name("sidebar.json").read_text())
        for role, items in expected.items():
            with self.subTest(role=role), self.assertNumQueries(1):
                self.assertEqual(sidebar_for_role(role), items)

    def test_role_changes_survive_reseeding(self):
        from django.core.management import call_command
        from .models import RoleMenuPermission
        from .services import sidebar_for_role

        grants = RoleMenuPermission.objects.filter(role="admin")
        grants.filter(menu__code="dashboard").update(label="Overview", order=999)
        grants.filter(menu__path="/notifications/snoozed").update(is_visible=False)
        call_command("seed_menus")
        items = sidebar_for_role("admin")
        self.assertEqual(items[-1]["label"], "Overview")
        group = next(item for item in items if item["id"] == "notifications")
        self.assertNotIn(
            "/notifications/snoozed", [child["path"] for child in group["children"]]
        )
        self.assertEqual(sidebar_for_role("superadmin")[0]["id"], "dashboard")

    def test_hidden_parent_and_empty_group(self):
        from .models import Menu, RoleMenuPermission
        from .services import sidebar_for_role

        Menu.objects.filter(code="notifications", parent=None).update(is_active=False)
        RoleMenuPermission.objects.filter(
            role="admin", menu__parent__code="sales"
        ).update(is_visible=False)
        codes = [item["id"] for item in sidebar_for_role("admin")]
        self.assertNotIn("notifications", codes)
        self.assertNotIn("sales", codes)

    def test_platform_owner_requires_superuser(self):
        client = APIClient()
        client.force_authenticate(
            SimpleNamespace(
                pk=732,
                role="platform_owner",
                is_authenticated=True,
                is_superuser=False,
            )
        )
        self.assertEqual(client.get("/auth/sidebar/").status_code, 403)
