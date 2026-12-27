from uuid import uuid4
from subscriptions.utils import check_subscription_write_access
from django.core.exceptions import ValidationError as ModelValidationError
from django.db import transaction
from django.utils import timezone

from rest_framework.exceptions import PermissionDenied, ValidationError

from accounts.models import User
from notifications.services import create_retailer_notification
from accounts.views import create_audit_log

from .fsm import change_status
from .models import Expense, ExpensePayment

# ==========================================================
#                    EXPENSE STATUS
# ==========================================================

DRAFT = "draft"


# ==========================================================
#                    USER ROLE HELPERS
# ==========================================================


def is_authenticated_active_user(user):
    return bool(user and user.is_authenticated and user.is_active)


def is_platform_owner(user):
    return is_authenticated_active_user(user) and (
        user.is_superuser or getattr(user, "role", None) == "platform_owner"
    )


def get_user_role(user):
    return getattr(user, "role", None)


def is_retailer_owner(user):
    return get_user_role(user) == "superadmin"


def validate_user(user):
    if not is_authenticated_active_user(user):
        raise PermissionDenied("You are not authorized to perform this action.")


def check_expense_write(user):
    validate_retailer_user(user)
    if not is_platform_owner(user):
        if not user.retailer.is_active:
            raise PermissionDenied("Retailer account is inactive.")
        subscription = check_subscription_write_access(user.retailer)
        if not subscription.plan.is_active:
            raise PermissionDenied("This subscription plan is inactive.")


def validate_retailer_user(user):
    validate_user(user)

    if is_platform_owner(user):
        return

    if not getattr(user, "retailer_id", None):
        raise PermissionDenied("You are not associated with any retailer.")


# ==========================================================
#                 EXPENSE ACCESS VALIDATION
# ==========================================================


def validate_expense_access(user, expense):
    validate_user(user)

    # Platform Owner can access platform expenses only.
    if is_platform_owner(user):
        if expense.scope != "platform":
            raise PermissionDenied("You cannot access retailer expenses.")
        return

    # Retailer users cannot access platform expenses.
    if expense.scope != "retailer":
        raise PermissionDenied("You cannot access platform expenses.")

    validate_retailer_user(user)

    # Retailer ownership validation.
    if expense.retailer_id != user.retailer_id:
        raise PermissionDenied("You cannot access another retailer's expense.")

    role = get_user_role(user)

    # Only the owner can access all retailer branches.
    if role == "superadmin":
        return

    # Other users can access only their assigned branch.
    user_branch_id = getattr(user, "branch_id", None)

    if not user_branch_id:
        raise PermissionDenied("You are not assigned to any branch.")

    if expense.branch_id != user_branch_id:
        raise PermissionDenied("You cannot access another branch's expense.")


# ==========================================================
#                EXPENSE ACTION PERMISSIONS
# ==========================================================


def validate_create_permission(user):
    validate_user(user)

    if is_platform_owner(user):
        return

    validate_retailer_user(user)

    allowed_roles = (
        "superadmin",
        "admin",
        "store_manager",
        "pharmacist",
        "cashier",
        "staff",
    )

    if get_user_role(user) not in allowed_roles:
        raise PermissionDenied("You do not have permission to create expenses.")

    if not is_retailer_owner(user) and not getattr(user, "branch_id", None):
        raise PermissionDenied("You are not assigned to any branch.")


def validate_update_permission(user, expense):
    validate_expense_access(user, expense)

    if is_platform_owner(user):
        return

    if is_retailer_owner(user):
        return

    if expense.created_by_id != user.id:
        raise PermissionDenied("You can only update expenses created by you.")

    if expense.status != DRAFT:
        raise PermissionDenied("Only your own draft expenses can be updated.")


def validate_approval_permission(user, expense):
    validate_expense_access(user, expense)

    if is_platform_owner(user):
        return

    if get_user_role(user) != "superadmin":
        raise PermissionDenied("You do not have permission to approve expenses.")


def validate_payment_permission(user, expense):
    validate_expense_access(user, expense)

    if is_platform_owner(user):
        return

    if get_user_role(user) not in (
        "superadmin",
        "admin",
        "cashier",
    ):
        raise PermissionDenied("You do not have permission to record expense payments.")


def validate_cancellation_permission(user, expense):
    validate_expense_access(user, expense)

    if is_platform_owner(user):
        return

    if get_user_role(user) != "superadmin":
        raise PermissionDenied("You do not have permission to cancel expenses.")


# ==========================================================
#                  AUDIT LOG HELPER
# ==========================================================


def log_expense_action(
    *,
    user,
    expense,
    action,
    description,
    request=None,
):
    create_audit_log(
        user=user,
        action=action,
        model_name="Expense",
        object_id=expense.id,
        description=description,
        request=request,
    )


# ==========================================================
#                  GET LOCKED EXPENSE
# ==========================================================


def validate_expense(expense):
    # SET_NULL preserves historical expenses when their creator is removed.
    missing_creator = not expense._state.adding and expense.created_by_id is None
    try:
        expense.full_clean(exclude=["created_by"] if missing_creator else None)
    except ModelValidationError as exc:
        raise ValidationError(exc.message_dict) from exc


def get_locked_expense(expense_id):
    try:
        return Expense.objects.select_for_update().get(pk=expense_id)

    except Expense.DoesNotExist:
        raise ValidationError({"expense": "Expense does not exist."})


# ==========================================================
#                  CREATE EXPENSE
# ==========================================================


@transaction.atomic
def create_expense(
    *,
    user,
    validated_data,
    request=None,
):
    validate_create_permission(user)

    if is_platform_owner(user):
        validated_data["scope"] = "platform"
        validated_data["retailer"] = None
        validated_data["branch"] = None
    else:
        validated_data["scope"] = "retailer"
        validated_data["retailer"] = user.retailer

        if not is_retailer_owner(user):
            validated_data["branch"] = user.branch

    validated_data["created_by"] = user
    needs_review = not is_platform_owner(user) and user.role == "admin"
    validated_data["status"] = "pending_approval" if needs_review else DRAFT

    validated_data.setdefault("expense_number", "EXP-" + uuid4().hex[:16].upper())
    expense = Expense(**validated_data)
    validate_expense(expense)
    expense.save()

    if needs_review:
        owners = User.objects.filter(
            retailer=user.retailer, role="superadmin", is_active=True,
            is_deleted=False, is_superuser=False,
        )
        if not owners:
            raise ValidationError("No active retailer owner is available to review this request.")
        create_retailer_notification(
            retailer=user.retailer, branch=expense.branch, recipients=owners,
            expense=expense, notification_type="expense_request", title="Expense awaiting approval",
            message=(
                f"{user.username} requested ₹{expense.total_amount:,.2f} for {expense.title} "
                f"at {expense.branch.name} ({expense.expense_number})."
            ),
        )

    log_expense_action(
        user=user,
        expense=expense,
        action="EXPENSE_CREATED",
        description=(
            f"Expense {expense.expense_number} was created. "
            f"Amount: {expense.amount}. "
            f"Tax: {expense.tax_amount}. "
            f"Total: {expense.total_amount}."
        ),
        request=request,
    )

    return expense


# ==========================================================
#                  UPDATE EXPENSE
# ==========================================================


@transaction.atomic
def update_expense(
    *,
    expense_id,
    user,
    validated_data,
    request=None,
):
    expense = get_locked_expense(expense_id)

    validate_update_permission(user, expense)
    if expense.status != DRAFT:
        raise ValidationError("Only draft expenses can be edited.")

    old_values = {
        "title": expense.title,
        "amount": str(expense.amount),
        "tax_amount": str(expense.tax_amount),
        "expense_date": str(expense.expense_date),
        "category_id": expense.category_id,
        "branch_id": expense.branch_id,
    }

    allowed_fields = (
        "category",
        "branch",
        "title",
        "description",
        "expense_date",
        "amount",
        "tax_amount",
        "vendor_name",
        "invoice_number",
        "notes",
    )

    for field in allowed_fields:
        if field in validated_data:
            setattr(expense, field, validated_data[field])

    # Never allow ownership or status changes through this service.
    validate_expense(expense)

    expense.save()

    new_values = {
        "title": expense.title,
        "amount": str(expense.amount),
        "tax_amount": str(expense.tax_amount),
        "expense_date": str(expense.expense_date),
        "category_id": expense.category_id,
        "branch_id": expense.branch_id,
    }

    log_expense_action(
        user=user,
        expense=expense,
        action="EXPENSE_UPDATED",
        description=(
            f"Expense {expense.expense_number} was updated. "
            f"Previous values: {old_values}. "
            f"Updated values: {new_values}."
        ),
        request=request,
    )

    return expense


# ==========================================================
#                    APPROVE EXPENSE
# ==========================================================


@transaction.atomic
def approve_expense(
    *,
    expense_id,
    user,
    request=None,
):
    expense = get_locked_expense(expense_id)

    validate_approval_permission(user, expense)

    if expense.created_by_id == user.id and user.role != "superadmin":
        raise PermissionDenied("You cannot approve an expense created by yourself.")

    change_status(expense, "approve")
    expense.approved_by = user
    expense.approved_at = timezone.now()

    validate_expense(expense)

    expense.save(
        update_fields=[
            "status",
            "approved_by",
            "approved_at",
            "updated_at",
        ]
    )

    log_expense_action(
        user=user,
        expense=expense,
        action="EXPENSE_APPROVED",
        description=(
            f"Expense {expense.expense_number} was approved. "
            f"Amount: {expense.amount}. "
            f"Tax: {expense.tax_amount}. "
            f"Total: {expense.total_amount}."
        ),
        request=request,
    )

    return expense


# ==========================================================
#                    MARK EXPENSE PAID
# ==========================================================


@transaction.atomic
def mark_expense_paid(
    *,
    expense_id,
    user,
    payment_method=None,
    payment_reference=None,
    request=None,
):
    expense = get_locked_expense(expense_id)

    validate_payment_permission(user, expense)

    if not payment_method:
        raise ValidationError({"payment_method": "Payment method is required."})

    allowed_payment_methods = dict(Expense.PAYMENT_METHOD_CHOICES)

    if payment_method not in allowed_payment_methods:
        raise ValidationError(
            {
                "payment_method": (
                    "Invalid payment method. " "Select a valid payment method."
                )
            }
        )

    if len(payment_reference or "") > 150 or expense.remaining_amount <= 0:
        raise ValidationError("Check the payment reference and outstanding balance.")
    change_status(expense, "pay")
    ExpensePayment.objects.create(
        expense=expense, amount=expense.remaining_amount, paid_by=user,
        payment_number="EP-" + uuid4().hex.upper(), payment_method=payment_method,
        payment_reference=payment_reference or "",
    )
    expense.payment_method = payment_method
    expense.payment_reference = payment_reference or ""
    expense.paid_at = timezone.now()

    validate_expense(expense)

    expense.save(
        update_fields=[
            "payment_method",
            "payment_reference",
            "status",
            "paid_at",
            "updated_at",
        ]
    )

    log_expense_action(
        user=user,
        expense=expense,
        action="EXPENSE_PAID",
        description=(
            f"Expense {expense.expense_number} was marked as paid. "
            f"Amount: {expense.amount}. "
            f"Tax: {expense.tax_amount}. "
            f"Total: {expense.total_amount}. "
            f"Payment method: {expense.payment_method}. "
            f"Payment reference: {expense.payment_reference}."
        ),
        request=request,
    )

    return expense


# ==========================================================
#                    CANCEL EXPENSE
# ==========================================================


@transaction.atomic
def cancel_expense(
    *,
    expense_id,
    user,
    cancellation_reason,
    request=None,
):
    expense = get_locked_expense(expense_id)

    validate_cancellation_permission(user, expense)

    if not cancellation_reason or not cancellation_reason.strip():
        raise ValidationError(
            {"cancellation_reason": ("Cancellation reason is required.")}
        )

    change_status(expense, "cancel")
    expense.cancelled_by = user
    expense.cancelled_at = timezone.now()
    expense.cancellation_reason = cancellation_reason.strip()

    validate_expense(expense)

    expense.save(
        update_fields=[
            "status",
            "cancelled_by",
            "cancelled_at",
            "cancellation_reason",
            "updated_at",
        ]
    )

    log_expense_action(
        user=user,
        expense=expense,
        action="EXPENSE_CANCELLED",
        description=(
            f"Expense {expense.expense_number} was cancelled. "
            f"Reason: {expense.cancellation_reason}."
        ),
        request=request,
    )

    return expense


# ==========================================================
#                  GET EXPENSE SUMMARY
# ==========================================================


def get_expense_summary(queryset):
    from django.db.models import Count, Sum
    from django.db.models.functions import Coalesce

    summary = queryset.aggregate(
        total_expenses=Count("id"),
        total_amount=Coalesce(
            Sum("amount"),
            0,
        ),
        total_tax=Coalesce(
            Sum("tax_amount"),
            0,
        ),
    )

    summary["total_amount"] = summary["total_amount"] + summary["total_tax"]

    return summary
