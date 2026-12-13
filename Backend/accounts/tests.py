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
