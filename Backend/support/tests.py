from rest_framework.test import APITestCase

from accounts.models import Retailer, User
from .models import SupportTicket


class SupportTests(APITestCase):
    def setUp(self):
        self.shop = Retailer.objects.create(
            name="Main",
            owner_name="Test",
            mobile="9876543210",
            email="test@example.com",
        )
        self.user = User.objects.create(
            username="manager", retailer=self.shop, role="superadmin"
        )
        self.client.force_authenticate(self.user)

    def create_ticket(self):
        result = self.client.post(
            "/supports/tickets/create/",
            {
                "subject": "Invoice printing",
                "description": "Please check the receipt layout.",
                "priority": "high",
            },
        )
        self.assertEqual(result.status_code, 201, result.data)
        return SupportTicket.objects.get(pk=result.data["data"]["id"])

    def test_reply_and_close(self):
        ticket = self.create_ticket()
        url = f"/supports/tickets/{ticket.pk}/"
        reply = {"message": "The printer is online."}
        self.assertEqual(self.client.post(url + "reply/", reply).status_code, 201)
        self.assertEqual(ticket.messages.get().sender, self.user)
        self.assertEqual(
            self.client.patch(url + "status/", {"status": "closed"}).status_code, 200
        )
        self.assertEqual(self.client.post(url + "reply/", reply).status_code, 400)
        self.assertEqual(ticket.messages.count(), 1)

    def test_other_retailer_cannot_view_or_reply(self):
        ticket = self.create_ticket()
        shop = Retailer.objects.create(
            name="Other",
            owner_name="Test",
            mobile="9876543211",
            email="other@example.com",
        )
        self.client.force_authenticate(
            User.objects.create(username="other", retailer=shop, role="superadmin")
        )
        self.assertEqual(self.client.get("/supports/tickets/").data["data"], [])
        url = f"/supports/tickets/{ticket.pk}/"
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(
            self.client.post(url + "reply/", {"message": "Hello"}).status_code, 404
        )
        self.assertFalse(ticket.messages.exists())

    def test_invalid_ticket(self):
        result = self.client.post(
            "/supports/tickets/create/", {"subject": "  ", "description": "Example"}
        )
        self.assertEqual(result.status_code, 400)
        self.assertFalse(SupportTicket.objects.exists())

    def test_dashboard_is_platform_only(self):
        self.assertEqual(self.client.get("/supports/dashboard/").status_code, 403)
        self.client.force_authenticate(
            User.objects.create(
                username="owner", is_superuser=True, role="platform_owner"
            )
        )
        self.assertEqual(self.client.get("/supports/dashboard/").status_code, 200)
