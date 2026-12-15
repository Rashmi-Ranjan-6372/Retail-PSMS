from datetime import timedelta
from unittest.mock import patch

from django.test import TestCase
from django.utils import timezone
from rest_framework.serializers import ValidationError

from .models import User
from .serializers import LoginSerializer


class LoginWarningTests(TestCase):
    def setUp(self):
        # =====================================================
        # CREATE TEST USER
        # =====================================================

        self.user = User.objects.create(username="warning-test")

    def failure(self):
        # =====================================================
        # SUBMIT FAILED LOGIN
        # =====================================================
        serializer = LoginSerializer(
            data={"username": self.user.username, "password": "wrong"}
        )
        self.assertFalse(serializer.is_valid())
        return serializer.errors["non_field_errors"][0]

    # =====================================================
    # SIMULATE INCORRECT PASSWORDS
    # =====================================================

    @patch("accounts.serializers.authenticate", return_value=None)
    def test_warning_and_lock_sequence(self, authenticate):
        # =====================================================
        # VERIFY REMAINING ATTEMPT WARNINGS
        # =====================================================

        self.assertEqual(self.failure(), "Invalid credentials")
        self.assertIn("2 attempts left", self.failure())
        self.assertIn("1 attempt left", self.failure())
        # =====================================================
        # VERIFY LOCK ON FOURTH FAILURE
        # =====================================================

        locked = self.failure()
        self.assertIn("Account is locked until", locked)
        # =====================================================
        # VERIFY RETRIES DO NOT EXTEND THE LOCK
        # =====================================================

        self.assertEqual(self.failure(), locked)
        self.assertEqual(authenticate.call_count, 4)

        # =====================================================
        # SIMULATE LOCK EXPIRY
        # =====================================================
        self.user.refresh_from_db()
        self.user.account_locked_until = timezone.now() - timedelta(seconds=1)
        self.user.save(update_fields=["account_locked_until"])

        # =====================================================
        # VERIFY COUNTER RESTARTS AFTER EXPIRY
        # =====================================================
        self.assertEqual(self.failure(), "Invalid credentials")
        self.user.refresh_from_db()
        self.assertEqual(self.user.failed_login_attempts, 1)
        self.assertIsNone(self.user.account_locked_until)

    # =====================================================
    # A CORRECT PASSWORD CLEARS EVERY UNLOCKED WARNING
    # =====================================================
    def test_success_resets_each_unlocked_state(self):
        self.user.set_password("test-password")
        self.user.save()
        for failures in range(4):
            with self.subTest(failures=failures):
                self.user.failed_login_attempts = failures
                self.user.save(update_fields=["failed_login_attempts"])
                serializer = LoginSerializer(
                    data={
                        "username": self.user.username,
                        "password": "test-password",
                    }
                )
                self.assertTrue(serializer.is_valid(), serializer.errors)
                self.user.refresh_from_db()
                self.assertEqual(self.user.failed_login_attempts, 0)
                self.assertIsNone(self.user.account_locked_until)

    # =====================================================
    # THE LOCK ENDS AT THE EXACT EXPIRY TIME
    # =====================================================
    def test_lock_expiry_boundary(self):
        now = timezone.now()
        self.user.failed_login_attempts = 4
        self.user.account_locked_until = now
        self.assertEqual(
            LoginSerializer.current_state(self.user, now - timedelta(seconds=1)),
            LoginSerializer.State.LOCKED,
        )
        self.assertEqual(
            LoginSerializer.current_state(self.user, now), LoginSerializer.State.READY
        )

    # =====================================================
    # A DELAYED REQUEST MUST NOT ERASE A NEW LOCK
    # =====================================================
    def test_stale_success_cannot_clear_lock(self):
        stale = User.objects.get(pk=self.user.pk)
        self.user.failed_login_attempts = 3
        self.user.save(update_fields=["failed_login_attempts"])
        serializer = LoginSerializer()
        serializer.apply_result(self.user, password_correct=False)
        with self.assertRaisesMessage(ValidationError, "Account is locked until"):
            serializer.apply_result(stale, password_correct=True)
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_account_locked())

    # =====================================================
    # WRONG OWNER PASSWORDS STILL FAIL WITHOUT A LOCKOUT
    # =====================================================
    @patch("accounts.serializers.authenticate", return_value=None)
    def test_owner_failures_never_lock(self, authenticate):
        self.user.role = "platform_owner"
        self.user.save(update_fields=["role"])
        for _ in range(6):
            self.assertEqual(self.failure(), "Invalid credentials")
        self.assertEqual(authenticate.call_count, 6)
        self.user.refresh_from_db()
        self.assertEqual(self.user.failed_login_attempts, 0)
        self.assertIsNone(self.user.account_locked_until)

    # =====================================================
    # AN OLD LOCK MUST NOT BLOCK A VALID OWNER PASSWORD
    # =====================================================
    def test_owner_can_sign_in_during_previous_lock(self):
        self.user.is_superuser = True
        self.user.set_password("owner-test-password")
        self.user.failed_login_attempts = 4
        self.user.account_locked_until = timezone.now() + timedelta(minutes=30)
        self.user.save()
        self.assertFalse(self.user.is_account_locked())
        serializer = LoginSerializer(
            data={
                "username": self.user.username,
                "password": "owner-test-password",
            }
        )
        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.user.refresh_from_db()
        self.assertEqual(self.user.failed_login_attempts, 0)
        self.assertIsNone(self.user.account_locked_until)


class RetailerListQueryTests(TestCase):
    def test_counts_use_one_query_and_exclude_deleted_records(self):
        from types import SimpleNamespace
        from branches.models import Branch
        from .models import Retailer
        from .views import RetailerSubscriptionListView

        owner = User.objects.create(username="owner", is_superuser=True)
        shop = Retailer.objects.create(name="Shop", email="shop@example.test")
        empty = Retailer.objects.create(name="Empty", email="empty@example.test")
        for index in range(3):
            User.objects.create(username=f"staff{index}", retailer=shop, is_deleted=index == 2)
            Branch.objects.create(
                retailer=shop, name=f"Branch {index}", code=f"B{index}",
                deleted_at=timezone.now() if index == 2 else None,
            )

        view = RetailerSubscriptionListView()
        view.setup(SimpleNamespace(user=owner))
        view.format_kwarg = None
        with self.assertNumQueries(1):
            result = view.list(view.request).data
        counts = {r["id"]: (r["current_users"], r["current_branches"]) for r in result["data"]}
        self.assertEqual(result["count"], 2)
        self.assertEqual(counts, {shop.pk: (2, 2), empty.pk: (0, 0)})


class LoginEmailTests(TestCase):
    def setUp(self):
        self.user = User.objects.create(username="otp-test", is_superuser=True)

    @patch("accounts.views.send_user_auth_email")
    @patch("accounts.views.LoginSerializer.validate")
    def test_unreadable_smtp_password(self, validate, send):
        from cryptography.fernet import InvalidToken

        validate.return_value = self.user
        send.side_effect = InvalidToken()
        for url, payload in [
            ("/auth/login/", {"username": self.user.username, "password": "test"}),
            ("/auth/resend-otp/", {"user_id": self.user.pk}),
        ]:
            with self.subTest(url=url):
                response = self.client.post(url, payload)
                self.assertEqual(response.status_code, 503)
                self.assertIn("email settings", response.json()["message"])
                self.assertFalse(self.user.otps.exists())
                if url == "/auth/login/":
                    self.assertTrue(response.json()["smtp_recovery_available"])
                else:
                    self.assertNotIn("smtp_recovery_available", response.json())

    @patch("accounts.views.send_user_auth_email", side_effect=OSError())
    @patch("accounts.views.LoginSerializer.validate")
    def test_admin_delivery_failure_does_not_offer_recovery(self, validate, send):
        self.user.is_superuser = False
        self.user.role = "admin"
        validate.return_value = self.user
        response = self.client.post("/auth/login/", {"username": "otp-test", "password": "test"})
        self.assertEqual(response.status_code, 503)
        self.assertNotIn("smtp_recovery_available", response.json())


class PurgeTests(TestCase):
    def setUp(self):
        from .models import Retailer
        from masters.models import Category, Manufacturer, Product, ProductVariant

        self.first, self.other = [
            Retailer.objects.create(name=name, email=name + "@example.org")
            for name in ("first", "other")
        ]
        self.category = Category.objects.create(retailer=self.first, name="category")
        self.product = Product.objects.create(
            retailer=self.first, name="product", category=self.category,
            manufacturer=Manufacturer.objects.create(retailer=self.first, name="maker"),
        )
        self.variant = ProductVariant.objects.create(product=self.product, variant_name="box")

    def test_nested_dependencies(self):
        from .retailer_purge import purge_retailer
        from support.models import SupportTicket

        ticket = SupportTicket.objects.create(retailer=self.first, subject="test", description="test")
        purge_retailer(self.first)
        for obj in (self.variant, self.product, ticket, self.category):
            self.assertFalse(type(obj).objects.filter(pk=obj.pk).exists())
        self.other.refresh_from_db()

    def test_cross_retailer_protection(self):
        from .retailer_purge import RetailerPurgeConflict, purge_retailer

        type(self.product).objects.filter(pk=self.product.pk).update(retailer=self.other)
        with self.assertRaises(RetailerPurgeConflict):
            purge_retailer(self.first)
        self.first.refresh_from_db()
        self.variant.refresh_from_db()


class RetailerBrandingTests(TestCase):
    url = "/auth/retailer-branding/"

    def setUp(self):
        from tempfile import TemporaryDirectory
        from rest_framework.test import APIClient
        from .models import Retailer

        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.enterContext(self.settings(MEDIA_ROOT=directory.name))
        self.shop = Retailer.objects.create(name="Shop", email="shop@example.org")
        self.owner = User.objects.create(username="owner", role="superadmin", retailer=self.shop)
        self.client = APIClient()
        self.client.force_authenticate(self.owner)

    def test_upload_employee_visibility_and_reset(self):
        from io import BytesIO
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile

        stream = BytesIO()
        Image.new("RGB", (300, 150), "green").save(stream, "PNG")
        file = SimpleUploadedFile("logo.png", stream.getvalue(), content_type="image/png")
        response = self.client.put(self.url, {"logo": file}, format="multipart")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertTrue(response.data["logo"].startswith("data:image/png;base64,"))
        staff = User.objects.create(username="staff", role="staff", retailer_id=self.shop.pk)
        self.client.force_authenticate(staff)
        self.assertEqual(self.client.get(self.url).data, response.data)
        self.assertEqual(self.client.delete(self.url).status_code, 403)
        self.assertEqual(self.client.put(self.url, {}).status_code, 403)
        self.client.force_authenticate(self.owner)
        previous = self.shop.logo.path
        with self.captureOnCommitCallbacks(execute=True):
            self.assertIsNone(self.client.delete(self.url).data["logo"])
        from pathlib import Path
        self.assertFalse(Path(previous).exists())

    def test_scoped_to_current_retailer(self):
        from .models import Retailer
        other = Retailer.objects.create(name="Other", email="other@example.org")
        response = self.client.get(self.url, {"retailer_id": other.pk})
        self.assertEqual(response.data, {"name": "Shop", "logo": None})
        self.owner.role = "platform_owner"
        self.assertEqual(self.client.get(self.url).status_code, 403)
        self.assertEqual(self.client.put(self.url, {}).status_code, 403)

    def test_invalid_image(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        upload = SimpleUploadedFile("logo.png", b"invalid")
        self.assertEqual(self.client.put(self.url, {"logo": upload}, format="multipart").status_code, 400)


class RetailerInvitationTests(TestCase):
    @patch("accounts.views.send_user_auth_email", return_value=1)
    @patch("accounts.views.send_platform_email", return_value=1)
    def test_invitation_password_and_sign_in(self, welcome, login_email):
        from django.conf import settings
        from rest_framework.test import APIClient
        from subscriptions.models import SubscriptionPlan

        plan = SubscriptionPlan.objects.create(name="Starter", plan_type="starter")
        api = APIClient()
        api.force_authenticate(User.objects.create(username="owner", is_superuser=True))
        response = api.post("/auth/create-retailer/", {
            "retailer_name": "Sample Pharmacy", "mobile": "9876543210",
            "email": "shop@example.org", "owner_name": "Sample Owner",
            "branch_name": "Main", "plan_id": plan.pk, "billing_cycle": "monthly",
            "start_date": timezone.localdate().isoformat(),
        })
        self.assertEqual(response.status_code, 201, response.content)
        user = User.objects.get(email="shop@example.org")
        invitation = user.password_setup_tokens.get()
        self.assertEqual(welcome.call_args.kwargs["recipient_list"], [user.email])
        message = welcome.call_args.kwargs["message"]
        self.assertIn(f"{settings.PASSWORD_SETUP_URL.rstrip('/')}/{invitation.token}", message)
        self.assertIsNone(invitation.otp)
        self.assertIsNone(invitation.otp_expires_at)
        self.assertNotIn("OTP", message)
        login_email.assert_not_called()
        self.assertIn(user.username, message)
        api.force_authenticate(None)
        token = str(invitation.token)
        password = "Test-setup-123"
        payload = {"token": token, "password": password, "confirm_password": password}
        self.assertEqual(api.post("/auth/set-password/", payload).status_code, 200)
        self.assertEqual(api.post("/auth/set-password/", payload).status_code, 400)
        login = api.post("/auth/login/", {"username": user.username, "password": password})
        self.assertTrue(login.data["otp_required"])
        login_email.assert_called_once()

    def test_forgot_password_still_requires_otp(self):
        user = User.objects.create(username="reset-owner")
        token = user.password_setup_tokens.create(
            purpose="password_reset", expires_at=timezone.now() + timedelta(hours=1),
            otp="123456", otp_expires_at=timezone.now() + timedelta(minutes=10),
        )
        data = {"token": str(token.token), "password": "Sample-123", "confirm_password": "Sample-123"}
        self.assertEqual(self.client.post("/auth/set-password/", data).status_code, 403)
        verify = self.client.post("/auth/verify-password-setup-otp/", {"token": data["token"], "otp": token.otp})
        self.assertEqual(verify.status_code, 200)
        self.assertEqual(self.client.post("/auth/set-password/", data).status_code, 200)
