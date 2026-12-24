from datetime import timedelta
from enum import IntEnum
from django.utils import timezone
from django.db import transaction
from rest_framework import serializers
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from accounts.models import Retailer, User
from branches.models import Branch
from subscriptions.models import (
    SubscriptionPlan,
    RetailerSubscription
)


class RetailerCreateSerializer(serializers.Serializer):

    retailer_name = serializers.CharField(max_length=255)
    owner_name = serializers.CharField(max_length=255)
    mobile = serializers.CharField(max_length=15)
    email = serializers.EmailField()
    address = serializers.CharField(required=False, allow_blank=True)
    gst_number = serializers.CharField(required=False, allow_blank=True)
    license_number = serializers.CharField(required=False, allow_blank=True)
    branch_name = serializers.CharField(max_length=255)

    plan_id = serializers.IntegerField()

    billing_cycle = serializers.ChoiceField(
        choices=["monthly", "yearly"]
    )

    start_date = serializers.DateField()

    def validate_email(self, value):

        if Retailer.objects.filter(email=value).exists():
            raise serializers.ValidationError(
                "Retailer email already exists."
            )

        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError(
                "User email already exists."
            )

        return value

    def validate_mobile(self, value):

        if Retailer.objects.filter(mobile=value).exists():
            raise serializers.ValidationError(
                "Mobile number already exists."
            )

        return value

    def validate_plan_id(self, value):

        if not SubscriptionPlan.objects.filter(
            id=value,
            is_active=True
        ).exists():

            raise serializers.ValidationError(
                "Invalid subscription plan."
            )

        return value

    @transaction.atomic
    def create(self, validated_data):

        request = self.context.get("request")

        retailer = Retailer.objects.create(
            name=validated_data["retailer_name"],
            owner_name=validated_data["owner_name"],
            mobile=validated_data["mobile"],
            email=validated_data["email"],
            address=validated_data.get("address", ""),
            gst_number=validated_data.get("gst_number", ""),
            license_number=validated_data.get("license_number", ""),
            created_by=request.user
        )

        branch = Branch.objects.create(
            retailer=retailer,
            name=validated_data["branch_name"],
            address=validated_data.get("address", ""),
            phone=validated_data["mobile"],
            email=validated_data["email"],
            license_number=validated_data.get("license_number", ""),
            gst_number=validated_data.get("gst_number", ""),
            created_by=request.user
        )

        first_word = (
            validated_data["retailer_name"]
            .split()[0]
            .upper()
        )

        last_four = validated_data["mobile"][-4:]

        base_username = f"{first_word}{last_four}"

        username = base_username
        counter = 1

        while User.objects.filter(
            username=username
        ).exists():

            username = f"{base_username}{counter}"
            counter += 1

        superadmin = User.objects.create(
            username=username,
            email=validated_data["email"],
            phone=validated_data["mobile"],
            role="superadmin",
            retailer=retailer,
            branch=branch,
            created_by=request.user,
            is_active=True,
            is_staff=True
        )

        superadmin.set_unusable_password()
        superadmin.save(update_fields=["password"])

        plan = SubscriptionPlan.objects.get(
            id=validated_data["plan_id"]
        )

        billing_cycle = validated_data["billing_cycle"]

        start_date = validated_data["start_date"]

        if billing_cycle == "yearly":
            expiry_date = start_date + timedelta(days=365)
        else:
            expiry_date = start_date + timedelta(days=30)

        subscription = RetailerSubscription.objects.create(
            retailer=retailer,
            plan=plan,
            billing_cycle=billing_cycle,
            start_date=start_date,
            expiry_date=expiry_date,
            status="active"
        )

        return {
            "retailer": retailer,
            "branch": branch,
            "user": superadmin,
            "subscription": subscription
        }
    
# ===========================================================
#                       SETPASSWORD
# ===========================================================
class SetPasswordSerializer(serializers.Serializer):
    token = serializers.UUIDField()
    password = serializers.CharField(min_length=8)
    confirm_password = serializers.CharField()

    def validate(self, attrs):

        if (
            attrs["password"] !=
            attrs["confirm_password"]
        ):
            raise serializers.ValidationError(
                "Passwords do not match"
            )

        return attrs

# =========================================================
#               SUBSCRIPTION SERIALIZERS
# =========================================================
class AssignSubscriptionSerializer(serializers.Serializer):

    retailer_id = serializers.IntegerField()
    plan_id = serializers.IntegerField()
    duration_days = serializers.IntegerField(default=30)

    def validate(self, attrs):

        try:
            attrs["retailer"] = Retailer.objects.get(
                id=attrs["retailer_id"]
            )
        except Retailer.DoesNotExist:
            raise serializers.ValidationError(
                {"retailer_id": "Retailer not found"}
            )

        try:
            attrs["plan"] = SubscriptionPlan.objects.get(
                id=attrs["plan_id"],
                is_active=True
            )
        except SubscriptionPlan.DoesNotExist:
            raise serializers.ValidationError(
                {"plan_id": "Subscription plan not found"}
            )

        return attrs

    @transaction.atomic
    def save(self):

        retailer = self.validated_data["retailer"]
        plan = self.validated_data["plan"]
        duration_days = self.validated_data["duration_days"]

        start_date = timezone.now().date()
        expiry_date = start_date + timedelta(days=duration_days)

        from subscriptions.pauses import OPEN
        current = RetailerSubscription.objects.select_for_update().filter(retailer=retailer).first()
        if current and current.pauses.filter(state__in=OPEN).exists():
            raise serializers.ValidationError("Resolve the open pause request before reassigning this plan.")
        subscription, created = RetailerSubscription.objects.update_or_create(
            retailer=retailer,
            defaults={
                "plan": plan,
                "start_date": start_date,
                "expiry_date": expiry_date,
                "status": "active"
            }
        )

        return subscription

# =======================================================================
#       SUBSCRIPTION PLAN & RETAILER SUBSCRIPTION SERIALIZERS
# =======================================================================
class RetailerUpdateSerializer(serializers.ModelSerializer):

    class Meta:
        model = Retailer
        fields = [
            "name",
            "owner_name",
            "mobile",
            "email",
            "address",
            "gst_number",
            "license_number",
            "is_active",
        ]

    def validate_email(self, value):
        retailer = self.instance

        if Retailer.objects.filter(
            email__iexact=value
        ).exclude(pk=retailer.pk).exists():
            raise serializers.ValidationError(
                "This retailer email already exists."
            )

        if User.objects.filter(
            email__iexact=value
        ).exclude(retailer=retailer).exists():
            raise serializers.ValidationError(
                "This email is already used by another user."
            )

        return value

    def validate_mobile(self, value):
        retailer = self.instance

        if Retailer.objects.filter(
            mobile=value
        ).exclude(pk=retailer.pk).exists():
            raise serializers.ValidationError(
                "This mobile number already exists."
            )

        return value


class RetailerSubscriptionListSerializer(serializers.ModelSerializer):
    plan_name = serializers.CharField(source="subscription.plan.name", read_only=True)
    plan_type = serializers.CharField(source="subscription.plan.plan_type", read_only=True)
    max_users = serializers.IntegerField(source="subscription.plan.max_users", read_only=True)
    max_branches = serializers.IntegerField(source="subscription.plan.max_branches", read_only=True)
    subscription_status = serializers.CharField(source="subscription.status", read_only=True)
    start_date = serializers.DateField(source="subscription.start_date", read_only=True)
    expiry_date = serializers.DateField(source="subscription.expiry_date", read_only=True)
    current_users = serializers.IntegerField(read_only=True)
    current_branches = serializers.IntegerField(read_only=True)

    class Meta:
        model = Retailer

        fields = [
            "id",
            "name",
            "owner_name",
            "mobile",
            "email",
            "is_active",

            "plan_name",
            "plan_type",
            "subscription_status",
            "start_date",
            "expiry_date",

            "max_users",
            "max_branches",

            "current_users",
            "current_branches",
        ]


# =================================================================
#             RETAILER SERIALIZER FOR SEARCH * FILTER
# =================================================================
class RetailerSerializer(serializers.ModelSerializer):

    subscription_plan = serializers.SerializerMethodField()
    subscription_status = serializers.SerializerMethodField()

    class Meta:
        model = Retailer
        fields = [
            "id",
            "name",
            "owner_name",
            "mobile",
            "email",
            "is_active",
            "subscription_plan",
            "subscription_status",
            "created_at"
        ]

    def get_subscription_plan(self, obj):

        subscription = getattr(
            obj,
            "subscription",
            None
        )

        if subscription:
            return subscription.plan.name

        return None

    def get_subscription_status(self, obj):

        subscription = getattr(
            obj,
            "subscription",
            None
        )

        if subscription:
            return subscription.status

        return "No Subscription"

# ================= USER SERIALIZER ================= #

class UserSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "phone",
            "role",
            "retailer",
            "branch",
        ]

    def get_role(self, obj):
        if obj.is_superuser:
            return "platform_owner"
        return obj.role


# ================= CREATE STAFF ================= #

STAFF_ROLES = ("admin", "store_manager", "pharmacist", "cashier", "staff")


class UserListSerializer(UserSerializer):
    branch_name = serializers.CharField(source="branch.name", default=None)

    class Meta(UserSerializer.Meta):
        fields = UserSerializer.Meta.fields + ["branch_name", "is_active", "created_at"]


class CreateStaffSerializer(
    serializers.ModelSerializer
):

    password = serializers.CharField(
        write_only=True, trim_whitespace=False, min_length=8
    )

    email = serializers.EmailField(max_length=254)
    branch = serializers.IntegerField(required=False, min_value=1, write_only=True)
    role = serializers.CharField(
        required=False,
        default="staff"
    )

    class Meta:

        model = User

        fields = [
            "username",
            "email",
            "password",
            "phone",
            "role",
            "branch",
        ]

    # =====================================================
    # VALIDATE USERNAME
    # =====================================================

    def validate_username(
        self,
        value
    ):

        if User.objects.filter(
            username=value
        ).exists():

            raise serializers.ValidationError(
                "Username already exists"
            )

        return value

    # =====================================================
    # VALIDATE EMAIL
    # =====================================================

    def validate_email(
        self,
        value
    ):

        if User.objects.filter(
            email__iexact=value
        ).exists():

            raise serializers.ValidationError(
                "Email already exists"
            )

        return value

    # =====================================================
    # VALIDATE PASSWORD
    # =====================================================

    def validate_password(
        self,
        value
    ):

        validate_password(value)

        return value

    # =====================================================
    # CREATE USER
    # =====================================================

    def create(
        self,
        validated_data
    ):

        request = self.context.get(
            "request"
        )

        role = validated_data.pop(
            "role",
            "staff"
        )

        # =====================================================
        # ROLE RESTRICTION
        # =====================================================

        allowed_roles = []

        # PLATFORM OWNER
        if request.user.is_superuser:

            allowed_roles = [
                "superadmin",
                "admin",
                "manager",
                "staff",
            ]

        # RETAILER SUPERADMIN
        elif request.user.role == "superadmin":

            allowed_roles = STAFF_ROLES

        # ADMIN
        elif request.user.role == "admin":

            allowed_roles = [
                "staff",
            ]

        # STAFF CANNOT CREATE USERS
        else:

            raise serializers.ValidationError({
                "error": (
                    "You do not have permission "
                    "to create users"
                )
            })

        # =====================================================
        # INVALID ROLE CHECK
        # =====================================================

        if role not in allowed_roles:

            raise serializers.ValidationError({
                "role": (
                    f"You cannot create "
                    f"{role} users"
                )
            })

        # =====================================================
        # RETAILER / BRANCH ASSIGNMENT
        # =====================================================

        retailer = validated_data.pop(
            "retailer",
            request.user.retailer
        )

        branch = validated_data.pop(
            "branch",
            request.user.branch
        )

        # =====================================================
        # CREATE USER
        # =====================================================

        user = User.objects.create_user(
            username=validated_data["username"],
            email=validated_data["email"],
            password=validated_data["password"],
            phone=validated_data.get("phone"),
            role=role,
            retailer=retailer,
            branch=branch,
            is_active=True,
        )

        # =====================================================
        # PASSWORD CHANGE TIME
        # =====================================================

        user.password_changed_at = timezone.now()

        user.save(
            update_fields=[
                "password_changed_at"
            ]
        )

        return user


# =====================================================
# LOGIN
# =====================================================

class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    # =====================================================
    # PRESERVE PASSWORD WHITESPACE
    # =====================================================
    password = serializers.CharField(trim_whitespace=False, write_only=True)

    LOCK_MINUTES = 30

    # =====================================================
    # LOGIN STATES MATCH THE NUMBER OF FAILED PASSWORDS
    # =====================================================
    class State(IntEnum):
        READY = 0
        FIRST_FAILURE = 1
        TWO_ATTEMPTS_LEFT = 2
        ONE_ATTEMPT_LEFT = 3
        LOCKED = 4

    # =====================================================
    # EACH WRONG PASSWORD MOVES ONE STEP TOWARD LOCKOUT
    # =====================================================
    # A locked account can only leave LOCKED when its timer expires.
    ON_FAILURE = {
        State.READY: State.FIRST_FAILURE,
        State.FIRST_FAILURE: State.TWO_ATTEMPTS_LEFT,
        State.TWO_ATTEMPTS_LEFT: State.ONE_ATTEMPT_LEFT,
        State.ONE_ATTEMPT_LEFT: State.LOCKED,
    }

    @classmethod
    def current_state(cls, account, now):
        # =====================================================
        # IGNORE OLD PASSWORD LOCKS FOR PLATFORM OWNERS
        # =====================================================
        if account.is_platform_owner:
            return cls.State.READY

        # =====================================================
        # START FRESH WHEN THE LOCK HAS EXPIRED
        # =====================================================
        if account.account_locked_until:
            if account.account_locked_until > now:
                return cls.State.LOCKED
            return cls.State.READY

        # A missing timer cannot keep an account locked forever.
        return cls.State(min(account.failed_login_attempts, cls.State.ONE_ATTEMPT_LEFT))

    @staticmethod
    def lock_message(account):
        until = timezone.localtime(account.account_locked_until)
        return f"Account is locked until {until:%d-%m-%Y %H:%M %Z}"

    def apply_result(self, account, *, password_correct):
        # =====================================================
        # A CORRECT PASSWORD RESETS THE COUNT UNLESS LOCKED
        # =====================================================
        while True:
            now = timezone.now()
            state = self.current_state(account, now)
            if state == self.State.LOCKED:
                raise serializers.ValidationError(self.lock_message(account))

            # =====================================================
            # PLATFORM OWNERS STAY UNLOCKED EVEN AFTER A WRONG PASSWORD
            # =====================================================
            # READY only controls lockout. A wrong password still fails validation.
            if account.is_platform_owner or password_correct:
                next_state = self.State.READY
            else:
                next_state = self.ON_FAILURE[state]
            until = None
            if next_state == self.State.LOCKED:
                until = now + timedelta(minutes=self.LOCK_MINUTES)

            # =====================================================
            # SAVE ONLY IF ANOTHER REQUEST HAS NOT CHANGED THE COUNT
            # =====================================================
            # SQLite does not lock individual rows. If another request
            # won the race, read its result before choosing the next state.
            updated = User.objects.filter(
                pk=account.pk,
                role=account.role,
                is_active=account.is_active,
                failed_login_attempts=account.failed_login_attempts,
                account_locked_until=account.account_locked_until,
            ).update(
                failed_login_attempts=next_state.value,
                account_locked_until=until,
            )
            if updated:
                account.failed_login_attempts = next_state.value
                account.account_locked_until = until
                return next_state
            account.refresh_from_db()

    def validate(self, data):
        # =====================================================
        # CHECK THE LOCK BEFORE VERIFYING THE PASSWORD
        # =====================================================
        try:
            account = User.objects.get(username=data["username"])
            self.login_account = account
        except User.DoesNotExist:
            raise serializers.ValidationError("Invalid credentials")

        if self.current_state(account, timezone.now()) == self.State.LOCKED:
            raise serializers.ValidationError(self.lock_message(account))

        user = authenticate(username=data["username"], password=data["password"])
        if user is not None:
            if not user.is_active:
                raise serializers.ValidationError("Account is inactive")
            if getattr(user, "is_deleted", False):
                raise serializers.ValidationError("Account has been deleted")

            self.apply_result(user, password_correct=True)
            return user

        # =====================================================
        # SHOW A WARNING OR THE UNLOCK TIME AFTER A FAILURE
        # =====================================================
        state = self.apply_result(account, password_correct=False)
        if state == self.State.LOCKED:
            raise serializers.ValidationError(self.lock_message(account))
        if state in (self.State.TWO_ATTEMPTS_LEFT, self.State.ONE_ATTEMPT_LEFT):
            remaining = self.State.LOCKED - state
            attempts = "attempt" if remaining == 1 else "attempts"
            raise serializers.ValidationError(
                f"Invalid credentials. {remaining} {attempts} left before "
                f"your account is locked for {self.LOCK_MINUTES} minutes."
            )
        raise serializers.ValidationError("Invalid credentials")


# ================= VERIFY OTP ================= #

class VerifyOTPSerializer(serializers.Serializer):

    user_id = serializers.IntegerField()
    otp = serializers.CharField(max_length=6,min_length=6)

    def validate(self, data):

        try:
            user = User.objects.get(
                id=data["user_id"]
            )

        except User.DoesNotExist:

            raise serializers.ValidationError(
                "Invalid user"
            )

        data["user"] = user

        return data
    
# ================= RESEND OTP ================= #

class ResendOTPSerializer(serializers.Serializer):
    user_id = serializers.IntegerField()

    def validate(self, attrs):
        user_id = attrs.get("user_id")

        try:
            user = User.objects.get(
                id=user_id,
                is_active=True
            )
        except User.DoesNotExist:
            raise serializers.ValidationError(
                "User not found."
            )

        attrs["user"] = user
        return attrs
    

# ================= ADMIN RESET PASSWORD ================= #

class AdminResetPasswordSerializer(serializers.Serializer):
    username = serializers.CharField()
    new_password = serializers.CharField(write_only=True)

    def validate(self, data):
        request = self.context.get('request')

        try:
            user = User.objects.get(
                username=data['username']
            )

        except User.DoesNotExist:
            raise serializers.ValidationError(
                "User not found"
            )

        # ================= SUPER ADMIN ================= #

        if request.user.is_superuser or request.user.role == "superadmin":
            pass

        # ================= ADMIN RULES ================= #

        else:

            if user == request.user:
                raise serializers.ValidationError(
                    "You cannot reset your own password"
                )

            if user.role != 'staff':
                raise serializers.ValidationError(
                    "You can only reset staff passwords"
                )

            # ================= RETAILER SECURITY ================= #

            if user.retailer != request.user.retailer:
                raise serializers.ValidationError(
                    "You cannot access another retailer user"
                )

            # ================= BRANCH SECURITY ================= #

            if user.branch != request.user.branch:
                raise serializers.ValidationError(
                    "You cannot access another branch user"
                )

        validate_password(
            data['new_password']
        )

        data['user'] = user

        return data

    def save(self):
        user = self.validated_data['user']

        user.set_password(
            self.validated_data['new_password']
        )

        user.password_changed_at = timezone.now()

        user.save()

        return user
    
class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value):
        from .models import User

        if not User.objects.filter(email=value).exists():
            raise serializers.ValidationError(
                "No account found with this email."
            )

        return value