from types import SimpleNamespace

from django.test import SimpleTestCase
from rest_framework.test import APIClient


class SidebarTests(SimpleTestCase):
    def test_role_is_derived_from_authenticated_user(self):
        client = APIClient()
        url = "/auth/sidebar/"
        self.assertEqual(client.get(url).status_code, 401)
        for role in ("admin", "superadmin", "cashier", "staff", "pharmacist",
                     "store_manager", "platform_owner"):
            client.force_authenticate(SimpleNamespace(
                pk=731, role=role, is_authenticated=True, is_superuser=role == "platform_owner",
            ))
            response = client.get(url, {"role": "platform_owner"})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.data["role"], role)
            ids = [item["id"] for item in response.data["data"]]
            self.assertIn("dashboard", ids)
            self.assertEqual("retailer-management" in ids, role == "platform_owner")
            if role in ("admin", "superadmin"):
                menu = next(item for item in response.data["data"] if item["id"] == "notifications")
                self.assertEqual([link["path"] for link in menu["children"]], [
                    "/notifications", "/notifications/snoozed", "/account/notifications",
                ])
