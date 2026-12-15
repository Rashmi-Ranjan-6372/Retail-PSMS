from unittest.mock import patch

from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from .encryption import decrypt_password
from .models import PlatformEmailConfiguration, SMTPRecoveryCode
from .serializers import PlatformEmailConfigurationSerializer


class EmailSettingsTests(SimpleTestCase):
    def test_unreadable_password_requires_replacement(self):
        config = PlatformEmailConfiguration(
            encrypted_email_host_password="invalid", is_verified=True
        )
        serializer = PlatformEmailConfigurationSerializer(config)
        self.assertFalse(serializer.data["password_configured"])
        self.assertNotIn("encrypted_email_host_password", serializer.data)
        update = PlatformEmailConfigurationSerializer(
            config, data={"is_active": True}, partial=True
        )
        self.assertFalse(update.is_valid())
        self.assertIn("smtp_password", update.errors)


class PlatformSetupTests(TestCase):
    url = "/email-config/platform/setup/"

    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create(username="owner", role="platform_owner")
        self.client.force_authenticate(self.owner)
        self.payload = {
            "smtp_host": "smtp.gmail.com", "smtp_port": 587,
            "email_host_user": "owner@example.org", "from_email": "owner@example.org",
            "smtp_password": "test password", "use_tls": True, "use_ssl": False,
        }

    @patch("email_config.views.EmailMessage.send", return_value=1)
    def test_create_and_replace(self, send):
        for password in ("test password", "replacement"):
            self.payload["smtp_password"] = password
            response = self.client.post(self.url, self.payload, format="json")
            self.assertEqual(response.status_code, 200, response.content)
            config = PlatformEmailConfiguration.objects.get(pk=1)
            self.assertTrue(config.is_active and config.is_verified)
            self.assertEqual(decrypt_password(config.encrypted_email_host_password), password.replace(" ", ""))
            self.assertNotIn("smtp_password", response.data["data"])
        self.assertEqual(send.call_count, 2)

    @patch("email_config.views.EmailMessage.send", side_effect=OSError())
    def test_failure_preserves_existing_settings(self, send):
        old = PlatformEmailConfiguration.objects.create(
            smtp_host="old.example.org", email_host_user="user@example.org",
            from_email="user@example.org", encrypted_email_host_password="old",
            is_verified=True, is_active=True,
        )
        self.assertEqual(self.client.post(self.url, self.payload, format="json").status_code, 400)
        send.assert_called_once()
        old.refresh_from_db()
        self.assertEqual(old.smtp_host, "old.example.org")
        self.assertTrue(old.is_active and old.is_verified)

    @patch("email_config.views.send_smtp_test")
    def test_requires_owner(self, send):
        self.owner.role = "admin"
        self.assertEqual(self.client.post(self.url, self.payload, format="json").status_code, 403)
        send.assert_not_called()


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class RecoveryTests(TestCase):
    base = "/email-config/platform/"

    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.addCleanup(cache.clear)
        self.owner = User.objects.create_user(username="owner", role="platform_owner", password="secret")
        self.client = APIClient()
        self.client.force_authenticate(self.owner)

    def post(self, path, **data):
        return self.client.post(self.base + path + "/", data, format="json")

    def issue(self):
        result = self.post("codes", password="secret")
        self.assertEqual(result.status_code, 200, result.content)
        self.assertEqual(len(result.data["codes"]), 5)
        code = result.data["codes"][0]
        self.assertFalse(SMTPRecoveryCode.objects.filter(digest=code).exists())
        return code

    def verify(self, code, password="secret"):
        self.client.force_authenticate(None)
        return self.post("recovery/verify", username="owner", password=password, code=code)

    @patch("email_config.views.send_smtp_test")
    def test_one_use_no_login_and_retry(self, send):
        code = self.issue()
        self.assertEqual(self.verify(code, "bad").status_code, 403)
        result = self.verify(code)
        self.assertEqual(set(result.data), {"grant"})
        self.assertEqual(self.verify(code).status_code, 403)
        payload = dict(grant=result.data["grant"], smtp_host="smtp.example.org",
                       smtp_port=587, use_tls=True, use_ssl=False,
                       email_host_user="owner@example.org", from_email="owner@example.org",
                       smtp_password="new")
        send.side_effect = OSError()
        self.assertEqual(self.post("recovery/setup", **payload).status_code, 400)
        self.assertFalse(PlatformEmailConfiguration.objects.exists())
        send.side_effect = None
        self.assertEqual(self.post("recovery/setup", **payload).data, {"success": True})
        self.assertTrue(PlatformEmailConfiguration.objects.get().is_active)
        self.assertEqual(self.post("recovery/setup", **payload).status_code, 403)
        self.assertEqual(send.call_count, 2)
        self.assertIn(self.client.get(self.base).status_code, (401, 403))

    def test_non_owner_cannot_generate_or_exchange(self):
        code = self.issue()
        self.owner.role = "admin"
        self.owner.save()
        self.assertEqual(self.post("codes", password="secret").status_code, 403)
        self.assertEqual(self.verify(code).status_code, 403)

    def test_replaced_codes_and_expired_grant(self):
        old, new = self.issue(), self.issue()
        self.assertEqual(self.verify(old).status_code, 403)
        grant = self.verify(new).data["grant"]
        SMTPRecoveryCode.objects.filter(expires_at__isnull=False).update(expires_at=timezone.now())
        self.assertEqual(self.post("recovery/setup", grant=grant).status_code, 403)

    def test_rate_limit(self):
        for _ in range(5):
            self.assertEqual(self.verify("incorrect").status_code, 403)
        self.assertEqual(self.verify("incorrect").status_code, 429)

    def test_password_change_invalidates_codes(self):
        code = self.issue()
        self.owner.set_password("new")
        self.owner.save()
        self.assertEqual(self.verify(code, "new").status_code, 403)
