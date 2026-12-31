from datetime import timedelta
from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.serializers import ValidationError

from rest_framework.test import APIClient

from branches.models import Branch
from subscriptions.models import RetailerSubscription, SubscriptionPlan
from .models import AuditLog, LoginLog, Retailer, User, UserSession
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
    def test_implicit_page_count_at_limit_and_overflow(self):
        from types import SimpleNamespace
        from config.pagination import paginate
        from .models import Retailer

        Retailer.objects.bulk_create(
            [
                Retailer(name=f"Shop {i}", email=f"shop{i}@example.test")
                for i in range(100)
            ]
        )
        request = SimpleNamespace(query_params={})
        with self.assertNumQueries(1):
            rows, meta = paginate(
                request, Retailer.objects.order_by("pk"), include_count=True
            )
            ids = [row.pk for row in rows]
        self.assertEqual(len(ids), 100)
        self.assertEqual(meta, {"count": 100})

        Retailer.objects.create(name="Extra", email="extra@example.test")
        with self.assertNumQueries(2):
            rows, meta = paginate(
                request, Retailer.objects.order_by("pk"), include_count=True
            )
            self.assertEqual([row.pk for row in rows], ids)
        self.assertEqual(
            meta,
            {
                "count": 101,
                "page": 1,
                "page_size": 100,
                "pages": 2,
                "auto_paginated": True,
            },
        )

    def test_counts_use_one_query_and_exclude_deleted_records(self):
        from types import SimpleNamespace
        from branches.models import Branch
        from .models import Retailer
        from .views import RetailerSubscriptionListView

        owner = User.objects.create(username="owner", is_superuser=True)
        shop = Retailer.objects.create(name="Shop", email="shop@example.test")
        empty = Retailer.objects.create(name="Empty", email="empty@example.test")
        for index in range(3):
            User.objects.create(
                username=f"staff{index}", retailer=shop, is_deleted=index == 2
            )
            Branch.objects.create(
                retailer=shop,
                name=f"Branch {index}",
                code=f"B{index}",
                deleted_at=timezone.now() if index == 2 else None,
            )

        view = RetailerSubscriptionListView()
        view.setup(SimpleNamespace(user=owner))
        view.format_kwarg = None
        with self.assertNumQueries(1):
            result = view.list(view.request).data
        counts = {
            r["id"]: (r["current_users"], r["current_branches"]) for r in result["data"]
        }
        self.assertEqual(result["count"], 2)
        self.assertEqual(counts, {shop.pk: (2, 2), empty.pk: (0, 0)})

        view.request.query_params = {"page": "2", "page_size": "1"}
        with self.assertNumQueries(2):
            page = view.list(view.request).data
        self.assertEqual(page["count"], 2)
        self.assertEqual(page["pages"], 2)
        self.assertEqual(page["data"], result["data"][1:])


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
    def test_retailer_admin_delivery_failure_does_not_offer_recovery(
        self, validate, send
    ):
        self.user.is_superuser = False
        self.user.role = "superadmin"
        validate.return_value = self.user
        response = self.client.post(
            "/auth/login/", {"username": "otp-test", "password": "test"}
        )
        self.assertEqual(response.status_code, 503)
        self.assertNotIn("smtp_recovery_available", response.json())


class PurgeTests(TestCase):
    def setUp(self):
        from .models import Retailer
        from masters.models import Category, Product, ProductVariant

        self.first, self.other = [
            Retailer.objects.create(name=name, email=name + "@example.org")
            for name in ("first", "other")
        ]
        self.category = Category.objects.create(retailer=self.first, name="category")
        self.product = Product.objects.create(
            retailer=self.first,
            name="product",
            category=self.category,
        )
        self.variant = ProductVariant.objects.create(
            product=self.product, variant_name="box"
        )

    def test_nested_dependencies(self):
        from .retailer_purge import purge_retailer
        from support.models import SupportTicket

        ticket = SupportTicket.objects.create(
            retailer=self.first, subject="test", description="test"
        )
        purge_retailer(self.first)
        for obj in (self.variant, self.product, ticket, self.category):
            self.assertFalse(type(obj).objects.filter(pk=obj.pk).exists())
        self.other.refresh_from_db()

    def test_cross_retailer_protection(self):
        from .retailer_purge import RetailerPurgeConflict, purge_retailer

        type(self.product).objects.filter(pk=self.product.pk).update(
            retailer=self.other
        )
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
        self.owner = User.objects.create(
            username="owner", role="superadmin", retailer=self.shop
        )
        self.client = APIClient()
        self.client.force_authenticate(self.owner)

    def test_upload_employee_visibility_and_reset(self):
        from io import BytesIO
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile

        stream = BytesIO()
        Image.new("RGB", (300, 150), "green").save(stream, "PNG")
        file = SimpleUploadedFile(
            "logo.png", stream.getvalue(), content_type="image/png"
        )
        response = self.client.put(self.url, {"logo": file}, format="multipart")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertTrue(response.data["logo"].startswith("data:image/png;base64,"))
        staff = User.objects.create(
            username="staff", role="staff", retailer_id=self.shop.pk
        )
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
        self.assertEqual(
            self.client.put(self.url, {"logo": upload}, format="multipart").status_code,
            400,
        )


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
        response = api.post(
            "/auth/create-retailer/",
            {
                "retailer_name": "Sample Pharmacy",
                "mobile": "9876543210",
                "email": "shop@example.org",
                "owner_name": "Sample Owner",
                "branch_name": "Main",
                "plan_id": plan.pk,
                "billing_cycle": "monthly",
                "start_date": timezone.localdate().isoformat(),
            },
        )
        self.assertEqual(response.status_code, 201, response.content)
        user = User.objects.get(email="shop@example.org")
        invitation = user.password_setup_tokens.get()
        self.assertEqual(welcome.call_args.kwargs["recipient_list"], [user.email])
        message = welcome.call_args.kwargs["message"]
        self.assertIn(
            f"{settings.PASSWORD_SETUP_URL.rstrip('/')}/{invitation.token}", message
        )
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
        login = api.post(
            "/auth/login/", {"username": user.username, "password": password}
        )
        self.assertTrue(login.data["otp_required"])
        login_email.assert_called_once()

    def test_forgot_password_still_requires_otp(self):
        user = User.objects.create(username="reset-owner")
        token = user.password_setup_tokens.create(
            purpose="password_reset",
            expires_at=timezone.now() + timedelta(hours=1),
            otp="123456",
            otp_expires_at=timezone.now() + timedelta(minutes=10),
        )
        data = {
            "token": str(token.token),
            "password": "Sample-123",
            "confirm_password": "Sample-123",
        }
        self.assertEqual(self.client.post("/auth/set-password/", data).status_code, 403)
        verify = self.client.post(
            "/auth/verify-password-setup-otp/",
            {"token": data["token"], "otp": token.otp},
        )
        self.assertEqual(verify.status_code, 200)
        self.assertEqual(self.client.post("/auth/set-password/", data).status_code, 200)


class UserManagementTests(TestCase):
    def setUp(self):
        cache.clear()
        self.shop = Retailer.objects.create(name="Shop", email="shop@example.org")
        other = Retailer.objects.create(name="Other", email="other@example.org")
        self.foreign = Branch.objects.create(retailer=other, name="Other")
        self.main = Branch.objects.create(retailer=self.shop, name="Main")
        self.owner = User.objects.create(
            username="owner", role="superadmin", retailer=self.shop, branch=self.main
        )
        plan = SubscriptionPlan.objects.create(
            name="Starter", plan_type="starter", max_users=5
        )
        today = timezone.localdate()
        RetailerSubscription.objects.create(
            retailer=self.shop,
            plan=plan,
            billing_cycle="monthly",
            status="active",
            start_date=today,
            expiry_date=today + timedelta(days=30),
        )
        self.api = APIClient()
        self.api.force_authenticate(self.owner)

    @patch("accounts.views.send_user_auth_email")
    def test_branch_roles_login_without_otp(self, send):
        for role in ("admin", "store_manager", "pharmacist", "cashier", "staff"):
            with self.subTest(role=role):
                user = User.objects.create_user(
                    username=role,
                    role=role,
                    retailer=self.shop,
                    branch=self.main,
                    password="Strong-Example234",
                    email=f"{role}@example.org",
                )
                response = self.client.post(
                    "/auth/login/",
                    {
                        "username": role,
                        "password": "Strong-Example234",
                    },
                )
                self.assertEqual(response.status_code, 200)
                self.assertTrue(response.data["tokens"]["access"])
                self.assertFalse(response.data.get("otp_required"))
                self.assertFalse(user.otps.exists())
                resend = self.client.post("/auth/resend-otp/", {"user_id": user.pk})
                self.assertEqual(resend.status_code, 400)
        send.assert_not_called()

    def test_create_and_edit(self):
        payload = dict(
            username="worker",
            email="worker@example.org",
            password="Strong-Example234",
            role="cashier",
            branch=self.main.pk,
        )
        url = "/auth/create-staff/"
        for changes in [{"role": "superadmin"}, {"branch": self.foreign.pk}]:
            self.assertEqual(self.api.post(url, payload | changes).status_code, 400)
        result = self.api.post(url, payload)
        self.assertEqual(result.status_code, 201, result.content)
        pk = result.data["data"]["id"]
        self.assertEqual(
            self.api.get("/auth/users/filter/").data["data"][0]["branch_name"], "Main"
        )
        url = f"/auth/users/{pk}/"
        for changes in [{"role": "superadmin"}, {"branch": self.foreign.pk}]:
            self.assertEqual(self.api.patch(url, changes).status_code, 400)
        self.assertEqual(self.api.patch(url, {"role": "pharmacist"}).status_code, 200)
        self.assertEqual(User.objects.get(pk=pk).role, "pharmacist")
        self.assertEqual(
            self.api.patch(
                f"/auth/users/{self.owner.pk}/", {"role": "staff"}
            ).status_code,
            404,
        )
        self.assertEqual(self.api.get("/auth/users/audit-logs/").data["count"], 2)

    def test_owner_and_admin_audit_scope(self):
        second = Branch.objects.create(retailer=self.shop, name="Second")
        admin = User.objects.create(
            username="admin", role="admin", retailer=self.shop, branch=self.main
        )
        for branch in (self.main, second, self.foreign):
            actor = User.objects.create(
                username=branch.name, retailer=branch.retailer, branch=branch
            )
            AuditLog.objects.create(
                user=actor, action="create", model_name="Sale", object_id="1"
            )
        url = "/auth/users/audit-logs/"
        for branch in (self.main, None):
            self.owner.branch = branch
            result = self.api.get(url).data
            self.assertCountEqual(
                [row["branch_name"] for row in result["data"]], ["Main", "Second"]
            )
            self.assertEqual(result["stats"]["total"], 2)
            self.assertEqual(self.api.get(url, {"search": "Other"}).data["count"], 0)

        self.api.force_authenticate(admin)
        result = self.api.get(url, {"branch": second.pk}).data
        self.assertEqual([row["branch_name"] for row in result["data"]], ["Main"])
        self.assertEqual(
            result["stats"], {"total": 1, "users": 1, "first": 1, "second": 0}
        )
        self.assertEqual(self.api.get(url, {"search": "Second"}).data["count"], 0)
        for branch in (None, self.foreign):
            admin.branch = branch
            self.assertEqual(self.api.get(url).status_code, 403)
        admin.branch = self.main
        for section in ("sessions", "login-logs"):
            self.assertEqual(self.api.get(f"/auth/users/{section}/").status_code, 403)

    def test_sessions(self):
        worker = User.objects.create(
            username="worker", retailer=self.shop, branch=self.main
        )
        other = User.objects.create(
            username="elsewhere", retailer=self.foreign.retailer
        )
        for user in (worker, other):
            UserSession.objects.create(
                user=user, retailer=user.retailer, refresh_token="hidden"
            )
            LoginLog.objects.create(user=user, retailer=user.retailer)
        for section in ("sessions", "login-logs"):
            result = self.api.get(f"/auth/users/{section}/")
            self.assertEqual(result.data["count"], 1)
            self.assertNotContains(result, "hidden")
        self.assertEqual(
            self.api.post(f"/auth/users/{other.pk}/end-sessions/").status_code, 404
        )
        self.assertEqual(
            self.api.post(f"/auth/users/{worker.pk}/end-sessions/").status_code, 200
        )
        self.assertFalse(worker.sessions.get().is_active)
        self.assertTrue(other.sessions.get().is_active)
        self.api.force_authenticate(worker)
        self.assertEqual(self.api.get("/auth/users/sessions/").status_code, 403)

    def test_status_and_failed_login(self):
        worker = User.objects.create_user(
            username="worker",
            password="Example-Pass1234",
            retailer=self.shop,
            branch=self.main,
        )
        APIClient().post(
            "/auth/login/", {"username": "worker", "password": "incorrect"}
        )
        logs = self.api.get("/auth/users/login-logs/?status=failed&search=worker")
        self.assertEqual(logs.data["count"], 1)
        self.assertEqual(logs.data["data"][0]["branch_name"], "Main")
        for action, active in (("deactivate", False), ("reactivate", True)):
            response = self.api.patch(f"/auth/user/{action}/{worker.pk}/")
            self.assertEqual(response.status_code, 200)
            worker.refresh_from_db()
            self.assertEqual(worker.is_active, active)

    def test_locked_accounts_owner_only(self):
        second = Branch.objects.create(retailer=self.shop, name="Second")
        for name, branch, minutes in [
            ("admin", self.main, 10),
            ("worker", second, 20),
            ("expired", self.main, -1),
            ("outside", self.foreign, 10),
        ]:
            User.objects.create(
                username=name,
                branch=branch,
                retailer=branch.retailer,
                role="admin",
                failed_login_attempts=4,
                account_locked_until=timezone.now() + timedelta(minutes=minutes),
            )
        url = "/auth/users/locked-accounts/"
        result = self.api.get(url).data
        self.assertEqual(
            [row["username"] for row in result["data"]], ["admin", "worker"]
        )
        self.assertEqual(self.api.get(url, {"search": "Second"}).data["count"], 1)
        self.api.force_authenticate(User.objects.get(username="admin"))
        self.assertEqual(self.api.get(url).status_code, 403)

    def test_owner_unlocks_only_own_locked_staff(self):
        second = Branch.objects.create(retailer=self.shop, name="Second")

        def locked_user(name, branch):
            return User.objects.create(
                username=name,
                role="admin",
                retailer=branch.retailer,
                branch=branch,
                failed_login_attempts=4,
                account_locked_until=timezone.now() + timedelta(minutes=10),
            )

        worker = locked_user("worker", second)
        outside = locked_user("outside", self.foreign)
        url = f"/auth/users/{worker.pk}/unlock/"
        self.api.force_authenticate(locked_user("admin", self.main))
        self.assertEqual(self.api.post(url).status_code, 403)
        self.api.force_authenticate(self.owner)
        self.assertEqual(
            self.api.post(f"/auth/users/{outside.pk}/unlock/").status_code, 404
        )
        self.assertEqual(
            self.api.post(f"/auth/users/{self.owner.pk}/unlock/").status_code, 404
        )
        self.assertEqual(self.api.post(url).status_code, 200)
        worker.refresh_from_db()
        self.assertIsNone(worker.account_locked_until)
        self.assertEqual(worker.failed_login_attempts, 0)
        self.assertEqual(self.api.post(url).status_code, 409)
        self.assertEqual(
            AuditLog.objects.filter(
                user=self.owner,
                branch=second,
                object_id=str(worker.pk),
                action="update",
            ).count(),
            1,
        )
