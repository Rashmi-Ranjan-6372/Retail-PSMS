from django.db import transaction
from django.utils import timezone

from rest_framework.exceptions import PermissionDenied, ValidationError

from accounts.views import create_audit_log

from .models import Expense

# ==========================================================
#                    EXPENSE STATUS
# ==========================================================

DRAFT = "draft"
APPROVED = "approved"
PAID = "paid"
CANCELLED = "cancelled"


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


def is_retailer_admin(user):
    return get_user_role(user) in ("superadmin", "admin")


def validate_user(user):
    if not is_authenticated_active_user(user):
        raise PermissionDenied("You are not authorized to perform this action.")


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

    # Superadmin and Admin can access all retailer branches.
    if role in ("superadmin", "admin"):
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

    if not is_retailer_admin(user) and not getattr(user, "branch_id", None):
        raise PermissionDenied("You are not assigned to any branch.")


def validate_update_permission(user, expense):
    validate_expense_access(user, expense)

    if is_platform_owner(user):
        return

    if is_retailer_admin(user):
        return

    if expense.created_by_id != user.id:
        raise PermissionDenied("You can only update expenses created by you.")

    if expense.status != DRAFT:
        raise PermissionDenied("Only your own draft expenses can be updated.")


def validate_approval_permission(user, expense):
    validate_expense_access(user, expense)

    if is_platform_owner(user):
        return

    if get_user_role(user) not in ("superadmin", "admin"):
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

    if get_user_role(user) not in ("superadmin", "admin"):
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

        if not is_retailer_admin(user):
            validated_data["branch"] = user.branch

    validated_data["created_by"] = user
    validated_data["status"] = DRAFT

    expense = Expense(**validated_data)
    expense.full_clean()
    expense.save()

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
    expense.full_clean()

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

    if expense.status != DRAFT:
        raise ValidationError("Only draft expenses can be approved.")

    if expense.created_by_id == user.id:
        raise PermissionDenied("You cannot approve an expense created by yourself.")

    expense.status = APPROVED
    expense.approved_by = user
    expense.approved_at = timezone.now()

    expense.full_clean()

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

    if expense.status != APPROVED:
        raise ValidationError("Only approved expenses can be marked as paid.")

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

    expense.payment_method = payment_method
    expense.payment_reference = payment_reference or ""
    expense.status = PAID
    expense.paid_at = timezone.now()

    expense.full_clean()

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

    if expense.status == PAID:
        raise ValidationError(
            "Paid expenses cannot be cancelled directly. "
            "Use a reversal or refund process."
        )

    if expense.status == CANCELLED:
        raise ValidationError("This expense is already cancelled.")

    if not cancellation_reason or not cancellation_reason.strip():
        raise ValidationError(
            {"cancellation_reason": ("Cancellation reason is required.")}
        )

    expense.status = CANCELLED
    expense.cancelled_by = user
    expense.cancelled_at = timezone.now()
    expense.cancellation_reason = cancellation_reason.strip()

    expense.full_clean()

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
