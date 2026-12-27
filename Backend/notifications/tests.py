from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APITestCase

from notifications.models import Notification
from notifications.views import NotificationListView
from rest_framework.test import APIRequestFactory, force_authenticate


class NotificationTypeTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="owner", role="platform_owner"
        )

    def list_notifications(self, **params):
        request = APIRequestFactory().get("/", params)
        force_authenticate(request, user=self.user)
        return NotificationListView.as_view()(request)

    def test_filter_before_pagination(self):
        for kind in ("general", "general", "system_alert"):
            Notification.objects.create(
                scope="platform",
                recipient=self.user,
                notification_type=kind,
                title=kind,
                message=kind,
            )
        result = self.list_notifications(
            notification_type="general", page_size=1, page=2
        )
        self.assertEqual(result.data["count"], 2)
        self.assertEqual(result.data["data"][0]["notification_type"], "general")
        self.assertEqual(
            result.data["notification_types"]["system_alert"], "System Alert"
        )
        self.assertEqual(self.list_notifications(page=1).data["count"], 3)

    def test_invalid_type(self):
        self.assertEqual(
            self.list_notifications(notification_type="unknown").status_code, 400
        )


class NotificationBulkDeleteTests(APITestCase):
    def setUp(self):
        self.url = reverse("notification-bulk-delete")
        self.owner = get_user_model().objects.create_user(
            username="owner", role="platform_owner"
        )
        self.client.force_authenticate(self.owner)

    def test_only_selected_owned_notifications_are_deleted(self):
        other = get_user_model().objects.create_user(
            username="other", role="platform_owner"
        )
        first, second, keep, foreign = [
            Notification.objects.create(
                scope="platform", recipient=user, title="Test", message="Test"
            )
            for user in (self.owner, self.owner, self.owner, other)
        ]
        response = self.client.post(
            self.url, {"ids": [first.pk, second.pk, foreign.pk]}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["deleted"], 2)
        self.assertCountEqual(
            Notification.objects.filter(deleted_at=None).values_list("pk", flat=True),
            [keep.pk, foreign.pk],
        )

    def test_invalid_selection(self):
        for ids in ([], [0], ["bad"]):
            self.assertEqual(
                self.client.post(self.url, {"ids": ids}, format="json").status_code, 400
            )

    def test_authentication_required(self):
        self.client.force_authenticate(user=None)
        self.assertIn(
            self.client.post(self.url, {"ids": [1]}, format="json").status_code,
            (401, 403),
        )


class CenterTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="member", role="platform_owner", email="owner@example.com"
        )
        self.client.force_authenticate(self.user)
        self.item = self.create("Important")

    def create(self, title):
        return Notification.objects.create(
            scope="platform",
            recipient=self.user,
            priority="high",
            title=title,
            message="Details",
        )

    def change(self, action, **kwargs):
        return self.client.patch(
            reverse("notification-change"),
            {
                "action": action,
                "ids": [self.item.pk],
                **kwargs,
            },
            format="json",
        )

    def rows(self, **filters):
        return self.client.get(reverse("notification-list"), filters).data["data"]

    def test_filters_and_pin(self):
        self.create("Second")
        self.change("pin")
        self.assertEqual(self.rows()[0]["id"], self.item.pk)
        self.assertEqual(
            len(self.rows(search="important", priority="high", is_read="false")), 1
        )
        self.assertEqual(self.rows(end="2000-01-01"), [])
        self.assertEqual(self.rows(priority="low"), [])

    def test_folders_and_summary(self):
        self.change("archive")
        self.assertFalse(self.rows())
        self.assertEqual(len(self.rows(folder="archive")), 1)
        self.change("restore")
        self.change("resolve")
        summary = self.client.get(reverse("unread-notification-count")).data["data"]
        self.assertEqual((summary["resolved"], summary["unread_count"]), (1, 0))
        self.assertEqual(len(self.rows()), 1)
        self.assertFalse(self.rows(is_read="false"))
        self.client.delete(reverse("notification-delete", args=[self.item.pk]))
        self.assertEqual(len(self.rows(folder="trash")), 1)
        self.change("undo")
        self.assertEqual(len(self.rows()), 1)

    def test_snooze(self):
        from django.utils import timezone
        from datetime import timedelta

        self.assertEqual(self.change("snooze").status_code, 400)
        self.change("snooze", until=timezone.now() + timedelta(hours=1))
        self.assertEqual(self.rows(), [])
        self.assertEqual(len(self.rows(folder="snoozed")), 1)
        self.change("wake")
        self.assertFalse(self.rows()[0]["is_read"])

    def test_email_and_quiet_hours(self):
        from unittest.mock import patch
        from .tasks import deliver_notifications

        url = reverse("notification-preferences")
        self.assertEqual(self.client.get(url).data["preferences"]["channels"], {})
        prefs = {
            "channels": {"general": "email"},
            "quiet_start": "22:00",
            "quiet_end": "06:00",
        }
        self.assertEqual(self.client.put(url, prefs, format="json").status_code, 200)
        item = self.create("Private")
        self.assertFalse(item.in_app)
        with patch("email_config.services.email_service.send_platform_email") as send:
            with patch(
                "notifications.models.NotificationPreferences.quiet", return_value=True
            ):
                deliver_notifications()
                send.assert_not_called()
            with patch(
                "notifications.models.NotificationPreferences.quiet", return_value=False
            ):
                deliver_notifications()
                deliver_notifications()
                send.assert_called_once_with("Private", "Details", [self.user.email])

    def test_due_reminder_returns_above_newer_messages(self):
        from django.utils import timezone
        from datetime import timedelta

        other = self.create("Other")
        Notification.objects.filter(pk=other.pk).update(
            created_at=timezone.now() - timedelta(hours=1)
        )
        self.item.snoozed_until = timezone.now() - timedelta(milliseconds=1)
        self.item.created_at = timezone.now() - timedelta(days=3)
        self.item.save()
        self.assertEqual(self.rows()[0]["id"], self.item.pk)

    def test_change_and_restore_are_recipient_scoped(self):
        other = get_user_model().objects.create_user(username="different")
        self.client.force_authenticate(other)
        self.assertEqual(self.change("archive").data["updated"], 0)
        self.client.force_authenticate(self.user)
        self.client.delete(reverse("notification-delete", args=[self.item.pk]))
        self.client.force_authenticate(other)
        self.assertEqual(self.change("undo").data["updated"], 0)
        self.assertFalse(self.rows(folder="trash"))


class RetailerReminderTests(APITestCase):
    def test_each_admin_can_snooze_and_wake_only_their_own_alert(self):
        from accounts.models import Retailer
        from datetime import timedelta
        from django.utils import timezone

        shop = Retailer.objects.create(name="Store", email="shop@example.test")
        ids = []
        for role in ("admin", "superadmin"):
            user = get_user_model().objects.create_user(
                username=role, retailer=shop, role=role
            )
            self.client.force_authenticate(user)
            alert = Notification.objects.create(
                recipient=user,
                retailer=shop,
                scope="retailer",
                title="Expiry reminder",
                message="Check stock",
                notification_type="expiry_soon",
            )
            ids.append(alert.pk)
            payload = {"ids": ids}
            url = reverse("notification-change")
            result = self.client.patch(
                url,
                dict(
                    payload, action="snooze", until=timezone.now() + timedelta(hours=1)
                ),
                format="json",
            )
            self.assertEqual(result.data["updated"], 1)
            self.assertFalse(self.client.get(reverse("notification-list")).data["data"])
            rows = self.client.get(
                reverse("notification-list"), {"folder": "snoozed"}
            ).data["data"]
            self.assertEqual([row["id"] for row in rows], [alert.pk])
            self.client.patch(url, dict(payload, action="wake"), format="json")
            self.assertEqual(
                self.client.get(reverse("unread-notification-count")).data["data"][
                    "unread_count"
                ],
                1,
            )
