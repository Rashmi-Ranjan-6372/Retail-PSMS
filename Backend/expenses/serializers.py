
from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .fsm import available_actions
from .models import (
    ExpenseCategory,
    ExpenseVendor,
    Expense,
    ExpenseAttachment,
    ExpenseApproval,
    ExpensePayment,
    ExpenseAuditLog,
    RecurringExpense,
    ExpenseBudget,
    ExpenseReimbursement,
)


# ==========================================================
#                    HELPER FUNCTIONS
# ==========================================================

def get_user_scope(user):
    if user.is_superuser or getattr(user, "role", None) == "platform_owner":
        return "platform"

    return "retailer"


def is_platform_owner(user):
    return get_user_scope(user) == "platform"


def is_retailer_owner(user):
    return getattr(user, "role", None) == "superadmin"


def validate_model(instance):
    try:
        instance.full_clean()
    except DjangoValidationError as exc:
        if hasattr(exc, "message_dict"):
            raise serializers.ValidationError(exc.message_dict)
        raise serializers.ValidationError(exc.messages)


def validate_retailer(user):
    if not getattr(user, "retailer_id", None):
        raise serializers.ValidationError(
            "You are not associated with any retailer."
        )


def validate_branch_for_user(user, branch):
    validate_retailer(user)

    if branch is None:
        return

    if branch.retailer_id != user.retailer_id:
        raise serializers.ValidationError(
            "Selected branch does not belong to your retailer."
        )

    if not getattr(branch, "is_active", True):
        raise serializers.ValidationError(
            "Selected branch is inactive."
        )

    if getattr(branch, "deleted_at", None) is not None:
        raise serializers.ValidationError(
            "Selected branch has been deleted."
        )

    if not is_retailer_owner(user):
        if branch.pk != getattr(user, "branch_id", None):
            raise serializers.ValidationError(
                "You can only select your assigned branch."
            )


def validate_category_scope(category, user):
    if not category.is_active:
        raise serializers.ValidationError(
            "Selected expense category is inactive."
        )

    if is_platform_owner(user):
        if category.scope != "platform" or category.retailer_id is not None:
            raise serializers.ValidationError(
                "Platform expenses must use a platform expense category."
            )
    else:
        validate_retailer(user)

        if category.scope != "retailer":
            raise serializers.ValidationError(
                "Retailer expenses must use a retailer expense category."
            )

        if category.retailer_id != user.retailer_id:
            raise serializers.ValidationError(
                "Selected category does not belong to your retailer."
            )


def validate_vendor_scope(vendor, user):
    if not vendor.is_active:
        raise serializers.ValidationError(
            "Selected expense vendor is inactive."
        )

    if is_platform_owner(user):
        if vendor.scope != "platform" or vendor.retailer_id is not None:
            raise serializers.ValidationError(
                "Platform expenses must use a platform vendor."
            )
    else:
        validate_retailer(user)

        if vendor.scope != "retailer":
            raise serializers.ValidationError(
                "Retailer expenses must use a retailer vendor."
            )

        if vendor.retailer_id != user.retailer_id:
            raise serializers.ValidationError(
                "Selected vendor does not belong to your retailer."
            )


def validate_expense_access(user, expense):
    if is_platform_owner(user):
        if expense.scope != "platform":
            raise serializers.ValidationError(
                "You cannot access retailer expenses."
            )
        return

    validate_retailer(user)

    if expense.scope != "retailer":
        raise serializers.ValidationError(
            "You cannot access platform expenses."
        )

    if expense.retailer_id != user.retailer_id:
        raise serializers.ValidationError(
            "You cannot access another retailer's expense."
        )

    if not is_retailer_owner(user):
        user_branch_id = getattr(user, "branch_id", None)

        if not user_branch_id or expense.branch_id != user_branch_id:
            raise serializers.ValidationError(
                "You cannot access another branch's expense."
            )


def validate_expense_related_owner(expense, user):
    validate_expense_access(user, expense)


def get_scope_data(user):
    if is_platform_owner(user):
        return {
            "scope": "platform",
            "retailer": None,
            "branch": None,
        }

    validate_retailer(user)

    return {
        "scope": "retailer",
        "retailer": user.retailer,
    }


# ==========================================================
#                 EXPENSE CATEGORY SERIALIZER
# ==========================================================

class ExpenseCategorySerializer(serializers.ModelSerializer):

    retailer_name = serializers.CharField(
        source="retailer.name",
        read_only=True,
    )

    created_by_name = serializers.CharField(
        source="created_by.get_full_name",
        read_only=True,
    )

    class Meta:
        model = ExpenseCategory
        fields = (
            "id",
            "scope",
            "retailer",
            "retailer_name",
            "name",
            "description",
            "is_active",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        )

        read_only_fields = (
            "id",
            "scope",
            "retailer",
            "created_by",
            "created_at",
            "updated_at",
        )

    def validate_name(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Category name is required."
            )

        return value

    def validate(self, attrs):
        user = self.context["request"].user

        if is_platform_owner(user):
            attrs["scope"] = "platform"
            attrs["retailer"] = None
        else:
            validate_retailer(user)
            attrs["scope"] = "retailer"
            attrs["retailer"] = user.retailer

        return attrs

    def create(self, validated_data):
        validated_data["created_by"] = self.context["request"].user

        instance = ExpenseCategory(**validated_data)
        validate_model(instance)
        instance.save()

        return instance


# ==========================================================
#                  EXPENSE VENDOR SERIALIZER
# ==========================================================

class ExpenseVendorSerializer(serializers.ModelSerializer):

    retailer_name = serializers.CharField(
        source="retailer.name",
        read_only=True,
    )

    created_by_name = serializers.CharField(
        source="created_by.get_full_name",
        read_only=True,
    )

    class Meta:
        model = ExpenseVendor
        fields = (
            "id",
            "scope",
            "retailer",
            "retailer_name",
            "name",
            "contact_person",
            "phone",
            "email",
            "address",
            "gstin",
            "notes",
            "is_active",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        )

        read_only_fields = (
            "id",
            "scope",
            "retailer",
            "created_by",
            "created_at",
            "updated_at",
        )

    def validate_name(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Vendor name is required."
            )

        return value

    def validate(self, attrs):
        user = self.context["request"].user
        attrs.update(get_scope_data(user))

        return attrs

    def create(self, validated_data):
        validated_data["created_by"] = self.context["request"].user

        instance = ExpenseVendor(**validated_data)
        validate_model(instance)
        instance.save()

        return instance


# ==========================================================
#                    EXPENSE SERIALIZER
# ==========================================================

class ExpenseSerializer(serializers.ModelSerializer):
    available_actions = serializers.SerializerMethodField()
    bill = serializers.SerializerMethodField()

    def get_available_actions(self, expense):
        actions = available_actions(expense.status)
        request = self.context.get("request")
        if request and not (is_platform_owner(request.user) or is_retailer_owner(request.user)):
            return [action for action in actions if action == "pay" and request.user.role in ("admin", "cashier")]
        return actions

    def get_bill(self, expense):
        return next((row.file.name.split("/")[-1] for row in expense.attachments.all()), None)


    retailer_name = serializers.CharField(
        source="retailer.name",
        read_only=True,
    )

    branch_name = serializers.CharField(
        source="branch.name",
        read_only=True,
    )

    category_name = serializers.CharField(
        source="category.name",
        read_only=True,
    )

    vendor_display_name = serializers.CharField(
        source="vendor.name",
        read_only=True,
    )

    created_by_name = serializers.CharField(
        source="created_by.get_full_name",
        read_only=True,
    )

    approved_by_name = serializers.CharField(
        source="approved_by.get_full_name",
        read_only=True,
    )

    rejected_by_name = serializers.CharField(
        source="rejected_by.get_full_name",
        read_only=True,
    )

    cancelled_by_name = serializers.CharField(
        source="cancelled_by.get_full_name",
        read_only=True,
    )

    total_amount = serializers.DecimalField(
        max_digits=15,
        decimal_places=2,
        read_only=True,
    )

    net_payable_amount = serializers.DecimalField(
        max_digits=15,
        decimal_places=2,
        read_only=True,
    )

    paid_amount = serializers.DecimalField(
        max_digits=15,
        decimal_places=2,
        read_only=True,
    )

    remaining_amount = serializers.DecimalField(
        max_digits=15,
        decimal_places=2,
        read_only=True,
    )

    class Meta:
        model = Expense
        fields = (
            "id",
            "scope",
            "retailer",
            "retailer_name",
            "branch",
            "branch_name",
            "category",
            "category_name",
            "vendor",
            "vendor_display_name",
            "expense_number",
            "bill",
            "available_actions",
            "title",
            "description",
            "expense_date",
            "amount",
            "tax_amount",
            "gst_rate",
            "tds_amount",
            "total_amount",
            "net_payable_amount",
            "paid_amount",
            "remaining_amount",
            "payment_method",
            "payment_reference",
            "vendor_name",
            "invoice_number",
            "is_reimbursement",
            "reimbursement_to",
            "reimbursement_status",
            "status",
            "notes",
            "created_by",
            "created_by_name",
            "approved_by",
            "approved_by_name",
            "approved_at",
            "rejected_by",
            "rejected_by_name",
            "rejected_at",
            "rejection_reason",
            "paid_at",
            "cancelled_by",
            "cancelled_by_name",
            "cancelled_at",
            "cancellation_reason",
            "created_at",
            "updated_at",
        )

        read_only_fields = (
            "id",
            "scope",
            "retailer",
            "expense_number",
            "status",
            "payment_method",
            "payment_reference",
            "reimbursement_status",
            "created_by",
            "approved_by",
            "approved_at",
            "rejected_by",
            "rejected_at",
            "rejection_reason",
            "paid_at",
            "cancelled_by",
            "cancelled_at",
            "cancellation_reason",
            "created_at",
            "updated_at",
            "total_amount",
            "net_payable_amount",
            "paid_amount",
            "remaining_amount",
        )

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError(
                "Expense amount must be greater than zero."
            )

        return value

    def validate_tax_amount(self, value):
        if value < 0:
            raise serializers.ValidationError(
                "Tax amount cannot be negative."
            )

        return value

    def validate_gst_rate(self, value):
        if value < 0 or value > 100:
            raise serializers.ValidationError(
                "GST rate must be between 0 and 100."
            )

        return value

    def validate_tds_amount(self, value):
        if value < 0:
            raise serializers.ValidationError(
                "TDS amount cannot be negative."
            )

        return value

    def validate_category(self, category):
        validate_category_scope(
            category,
            self.context["request"].user,
        )

        return category

    def validate_vendor(self, vendor):
        if vendor is not None:
            validate_vendor_scope(
                vendor,
                self.context["request"].user,
            )

        return vendor

    def validate(self, attrs):
        user = self.context["request"].user

        if self.instance:
            validate_expense_access(user, self.instance)

        attrs.update(get_scope_data(user))

        category = attrs.get(
            "category",
            getattr(self.instance, "category", None),
        )

        vendor = attrs.get(
            "vendor",
            getattr(self.instance, "vendor", None),
        )

        if not is_platform_owner(user):
            branch = attrs.get(
                "branch",
                getattr(self.instance, "branch", None),
            )

            if is_retailer_owner(user):
                if "branch" in attrs:
                    validate_branch_for_user(user, branch)
            else:
                user_branch = getattr(user, "branch", None)

                if user_branch is None:
                    raise serializers.ValidationError(
                        "You are not assigned to a branch."
                    )

                if "branch" in attrs and branch != user_branch:
                    raise serializers.ValidationError({"branch": "Use your assigned branch."})
                validate_branch_for_user(user, user_branch)
                attrs["branch"] = user_branch

        if category:
            validate_category_scope(category, user)

        if vendor:
            validate_vendor_scope(vendor, user)

        if self.instance:
            if self.instance.status != "draft":
                raise serializers.ValidationError(
                    "Only draft expenses can be edited."
                )

        return attrs

    def create(self, validated_data):
        user = self.context["request"].user

        validated_data["created_by"] = user
        validated_data["status"] = "draft"

        instance = Expense(**validated_data)
        validate_model(instance)
        instance.save()

        return instance

    def update(self, instance, validated_data):
        for field, value in validated_data.items():
            setattr(instance, field, value)

        validate_model(instance)
        instance.save()

        return instance


# ==========================================================
#                EXPENSE ATTACHMENT SERIALIZER
# ==========================================================

class ExpenseAttachmentSerializer(serializers.ModelSerializer):

    uploaded_by_name = serializers.CharField(
        source="uploaded_by.get_full_name",
        read_only=True,
    )

    class Meta:
        model = ExpenseAttachment
        fields = (
            "id",
            "expense",
            "file",
            "file_name",
            "uploaded_by",
            "uploaded_by_name",
            "uploaded_at",
        )

        read_only_fields = (
            "id",
            "uploaded_by",
            "uploaded_at",
        )

    def validate_expense(self, expense):
        user = self.context["request"].user
        validate_expense_access(user, expense)

        if expense.status in ("paid", "cancelled"):
            raise serializers.ValidationError(
                "Attachments cannot be added to paid or cancelled expenses."
            )

        return expense

    def validate(self, attrs):
        uploaded_file = attrs.get("file")

        if uploaded_file:
            if uploaded_file.size > 10 * 1024 * 1024:
                raise serializers.ValidationError(
                    {"file": "Attachment size cannot exceed 10 MB."}
                )

            allowed_extensions = (
                ".pdf",
                ".jpg",
                ".jpeg",
                ".png",
                ".webp",
            )

            file_name = uploaded_file.name.lower()

            if not file_name.endswith(allowed_extensions):
                raise serializers.ValidationError(
                    {"file": "Only PDF and image attachments are allowed."}
                )

        return attrs

    def create(self, validated_data):
        validated_data["uploaded_by"] = self.context["request"].user

        instance = ExpenseAttachment(**validated_data)
        validate_model(instance)
        instance.save()

        return instance


# ==========================================================
#                EXPENSE APPROVAL SERIALIZER
# ==========================================================

class ExpenseApprovalSerializer(serializers.ModelSerializer):

    expense_number = serializers.CharField(
        source="expense.expense_number",
        read_only=True,
    )

    acted_by_name = serializers.CharField(
        source="acted_by.get_full_name",
        read_only=True,
    )

    class Meta:
        model = ExpenseApproval
        fields = (
            "id",
            "expense",
            "expense_number",
            "action",
            "acted_by",
            "acted_by_name",
            "comments",
            "acted_at",
        )

        read_only_fields = fields

    def to_representation(self, instance):
        user = self.context["request"].user
        validate_expense_access(user, instance.expense)

        return super().to_representation(instance)


# ==========================================================
#                 EXPENSE PAYMENT SERIALIZER
# ==========================================================

class ExpensePaymentSerializer(serializers.ModelSerializer):

    expense_number = serializers.CharField(
        source="expense.expense_number",
        read_only=True,
    )

    paid_by_name = serializers.CharField(
        source="paid_by.get_full_name",
        read_only=True,
    )

    class Meta:
        model = ExpensePayment
        fields = (
            "id",
            "expense",
            "expense_number",
            "payment_number",
            "amount",
            "payment_date",
            "payment_method",
            "payment_reference",
            "status",
            "paid_by",
            "paid_by_name",
            "notes",
            "reversed_by",
            "reversed_at",
            "reversal_reason",
            "created_at",
        )

        read_only_fields = (
            "id",
            "payment_number",
            "status",
            "paid_by",
            "reversed_by",
            "reversed_at",
            "reversal_reason",
            "created_at",
        )

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError(
                "Payment amount must be greater than zero."
            )

        return value

    def validate(self, attrs):
        user = self.context["request"].user

        expense = attrs.get(
            "expense",
            getattr(self.instance, "expense", None),
        )

        if expense is None:
            raise serializers.ValidationError(
                {"expense": "Expense is required."}
            )

        validate_expense_access(user, expense)

        if expense.status not in ("approved", "partially_paid"):
            raise serializers.ValidationError(
                "Only approved or partially paid expenses can receive payments."
            )

        if self.instance is None:
            amount = attrs.get("amount", Decimal("0.00"))

            if amount > expense.remaining_amount:
                raise serializers.ValidationError(
                    {
                        "amount": (
                            f"Payment cannot exceed the remaining amount "
                            f"of {expense.remaining_amount}."
                        )
                    }
                )

        return attrs


# ==========================================================
#                 EXPENSE AUDIT LOG SERIALIZER
# ==========================================================

class ExpenseAuditLogSerializer(serializers.ModelSerializer):

    expense_number = serializers.CharField(
        source="expense.expense_number",
        read_only=True,
    )

    performed_by_name = serializers.CharField(
        source="performed_by.get_full_name",
        read_only=True,
    )

    class Meta:
        model = ExpenseAuditLog
        fields = (
            "id",
            "expense",
            "expense_number",
            "action",
            "performed_by",
            "performed_by_name",
            "description",
            "old_values",
            "new_values",
            "ip_address",
            "created_at",
        )

        read_only_fields = fields

    def to_representation(self, instance):
        user = self.context["request"].user
        validate_expense_access(user, instance.expense)

        return super().to_representation(instance)


# ==========================================================
#               RECURRING EXPENSE SERIALIZER
# ==========================================================

class RecurringExpenseSerializer(serializers.ModelSerializer):

    retailer_name = serializers.CharField(
        source="retailer.name",
        read_only=True,
    )

    branch_name = serializers.CharField(
        source="branch.name",
        read_only=True,
    )

    category_name = serializers.CharField(
        source="category.name",
        read_only=True,
    )

    vendor_name = serializers.CharField(
        source="vendor.name",
        read_only=True,
    )

    created_by_name = serializers.CharField(
        source="created_by.get_full_name",
        read_only=True,
    )

    class Meta:
        model = RecurringExpense
        fields = (
            "id",
            "scope",
            "retailer",
            "retailer_name",
            "branch",
            "branch_name",
            "category",
            "category_name",
            "vendor",
            "vendor_name",
            "title",
            "description",
            "amount",
            "tax_amount",
            "frequency",
            "start_date",
            "end_date",
            "next_run_date",
            "last_generated_date",
            "is_active",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        )

        read_only_fields = (
            "id",
            "scope",
            "retailer",
            "last_generated_date",
            "created_by",
            "created_at",
            "updated_at",
        )

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError(
                "Recurring expense amount must be greater than zero."
            )

        return value

    def validate_tax_amount(self, value):
        if value < 0:
            raise serializers.ValidationError(
                "Tax amount cannot be negative."
            )

        return value

    def validate(self, attrs):
        user = self.context["request"].user

        if self.instance:
            if is_platform_owner(user):
                if self.instance.scope != "platform":
                    raise serializers.ValidationError(
                        "You cannot access retailer recurring expenses."
                    )
            else:
                validate_retailer(user)

                if self.instance.retailer_id != user.retailer_id:
                    raise serializers.ValidationError(
                        "You cannot access another retailer's recurring expenses."
                    )

                if not is_retailer_owner(user):
                    if self.instance.branch_id != getattr(user, "branch_id", None):
                        raise serializers.ValidationError(
                            "You cannot access another branch's recurring expenses."
                        )

        attrs.update(get_scope_data(user))

        branch = attrs.get(
            "branch",
            getattr(self.instance, "branch", None),
        )

        if not is_platform_owner(user):
            if is_retailer_owner(user):
                if "branch" in attrs:
                    validate_branch_for_user(user, branch)
            else:
                user_branch = getattr(user, "branch", None)

                if user_branch is None:
                    raise serializers.ValidationError(
                        "You are not assigned to a branch."
                    )

                validate_branch_for_user(user, user_branch)
                attrs["branch"] = user_branch

        category = attrs.get(
            "category",
            getattr(self.instance, "category", None),
        )

        vendor = attrs.get(
            "vendor",
            getattr(self.instance, "vendor", None),
        )

        if category:
            validate_category_scope(category, user)

        if vendor:
            validate_vendor_scope(vendor, user)

        return attrs

    def create(self, validated_data):
        validated_data["created_by"] = self.context["request"].user

        instance = RecurringExpense(**validated_data)
        validate_model(instance)
        instance.save()

        return instance

    def update(self, instance, validated_data):
        for field, value in validated_data.items():
            setattr(instance, field, value)

        validate_model(instance)
        instance.save()

        return instance


# ==========================================================
#                  EXPENSE BUDGET SERIALIZER
# ==========================================================

class ExpenseBudgetSerializer(serializers.ModelSerializer):

    retailer_name = serializers.CharField(
        source="retailer.name",
        read_only=True,
    )

    branch_name = serializers.CharField(
        source="branch.name",
        read_only=True,
    )

    category_name = serializers.CharField(
        source="category.name",
        read_only=True,
    )

    created_by_name = serializers.CharField(
        source="created_by.get_full_name",
        read_only=True,
    )

    class Meta:
        model = ExpenseBudget
        fields = (
            "id",
            "scope",
            "retailer",
            "retailer_name",
            "branch",
            "branch_name",
            "category",
            "category_name",
            "period",
            "year",
            "month",
            "budget_amount",
            "alert_threshold",
            "is_active",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        )

        read_only_fields = (
            "id",
            "scope",
            "retailer",
            "created_by",
            "created_at",
            "updated_at",
        )

    def validate_budget_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError(
                "Budget amount must be greater than zero."
            )

        return value

    def validate_alert_threshold(self, value):
        if value < 1 or value > 100:
            raise serializers.ValidationError(
                "Alert threshold must be between 1 and 100."
            )

        return value

    def validate(self, attrs):
        user = self.context["request"].user

        if self.instance:
            if is_platform_owner(user):
                if self.instance.scope != "platform":
                    raise serializers.ValidationError(
                        "You cannot access retailer budgets."
                    )
            else:
                validate_retailer(user)

                if self.instance.retailer_id != user.retailer_id:
                    raise serializers.ValidationError(
                        "You cannot access another retailer's budgets."
                    )

                if not is_retailer_owner(user):
                    if self.instance.branch_id != getattr(user, "branch_id", None):
                        raise serializers.ValidationError(
                            "You cannot access another branch's budgets."
                        )

        attrs.update(get_scope_data(user))

        branch = attrs.get(
            "branch",
            getattr(self.instance, "branch", None),
        )

        if not is_platform_owner(user):
            if is_retailer_owner(user):
                if "branch" in attrs:
                    validate_branch_for_user(user, branch)
            else:
                user_branch = getattr(user, "branch", None)

                if user_branch is None:
                    raise serializers.ValidationError(
                        "You are not assigned to a branch."
                    )

                validate_branch_for_user(user, user_branch)
                attrs["branch"] = user_branch

        category = attrs.get(
            "category",
            getattr(self.instance, "category", None),
        )

        if category:
            validate_category_scope(category, user)

        return attrs

    def create(self, validated_data):
        validated_data["created_by"] = self.context["request"].user

        instance = ExpenseBudget(**validated_data)
        validate_model(instance)
        instance.save()

        return instance

    def update(self, instance, validated_data):
        for field, value in validated_data.items():
            setattr(instance, field, value)

        validate_model(instance)
        instance.save()

        return instance


# ==========================================================
#              EXPENSE REIMBURSEMENT SERIALIZER
# ==========================================================

class ExpenseReimbursementSerializer(serializers.ModelSerializer):

    expense_number = serializers.CharField(
        source="expense.expense_number",
        read_only=True,
    )

    employee_name = serializers.CharField(
        source="employee.get_full_name",
        read_only=True,
    )

    paid_by_name = serializers.CharField(
        source="paid_by.get_full_name",
        read_only=True,
    )

    class Meta:
        model = ExpenseReimbursement
        fields = (
            "id",
            "expense",
            "expense_number",
            "employee",
            "employee_name",
            "amount",
            "status",
            "paid_by",
            "paid_by_name",
            "paid_at",
            "payment_reference",
            "notes",
            "created_at",
            "updated_at",
        )

        read_only_fields = (
            "id",
            "status",
            "paid_by",
            "paid_at",
            "created_at",
            "updated_at",
        )

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError(
                "Reimbursement amount must be greater than zero."
            )

        return value

    def validate(self, attrs):
        user = self.context["request"].user

        expense = attrs.get(
            "expense",
            getattr(self.instance, "expense", None),
        )

        if expense is None:
            raise serializers.ValidationError(
                {"expense": "Expense is required."}
            )

        validate_expense_access(user, expense)

        if not expense.is_reimbursement:
            raise serializers.ValidationError(
                "This expense is not marked as a reimbursement expense."
            )

        employee = attrs.get(
            "employee",
            getattr(self.instance, "employee", None),
        )

        if employee is None:
            raise serializers.ValidationError(
                {"employee": "Reimbursement employee is required."}
            )

        if not is_platform_owner(user):
            if getattr(employee, "retailer_id", None) != user.retailer_id:
                raise serializers.ValidationError(
                    {"employee": "Employee must belong to your retailer."}
                )

        if self.instance and self.instance.status != "pending":
            raise serializers.ValidationError(
                "Only pending reimbursements can be edited."
            )

        return attrs

    def create(self, validated_data):
        instance = ExpenseReimbursement(**validated_data)
        validate_model(instance)
        instance.save()

        return instance

    def update(self, instance, validated_data):
        for field, value in validated_data.items():
            setattr(instance, field, value)

        validate_model(instance)
        instance.save()

        return instance
