
from decimal import Decimal

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.utils.deconstruct import deconstructible
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q, Sum
from django.utils import timezone


# =====================================================
# EXPENSE CATEGORY
# =====================================================

class ExpenseCategory(models.Model):

    SCOPE_CHOICES = (("platform", "Platform"), ("retailer", "Retailer"))

    scope = models.CharField(max_length=20, choices=SCOPE_CHOICES)
    retailer = models.ForeignKey("accounts.Retailer", on_delete=models.CASCADE, related_name="expense_categories", null=True, blank=True)
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True, null=True)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_expense_categories")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(fields=["retailer", "name"], condition=Q(scope="retailer"), name="unique_retailer_expense_category"),
            models.UniqueConstraint(fields=["name"], condition=Q(scope="platform"), name="unique_platform_expense_category"),
            models.CheckConstraint(condition=Q(scope="platform", retailer__isnull=True) | Q(scope="retailer", retailer__isnull=False), name="expense_category_scope_valid"),
            models.CheckConstraint(condition=Q(scope__in=["platform", "retailer"]), name="expense_category_scope_choice_valid"),
        ]
        indexes = [
            models.Index(fields=["scope", "is_active"], name="expense_cat_scope_active_idx"),
            models.Index(fields=["retailer", "is_active"], name="exp_cat_ret_active_idx"),
        ]

    def clean(self):
        errors = {}

        if self.scope not in dict(self.SCOPE_CHOICES):
            errors["scope"] = "Invalid expense category scope."

        if self.scope == "platform" and self.retailer_id:
            errors["retailer"] = "Platform categories cannot belong to a retailer."

        if self.scope == "retailer" and not self.retailer_id:
            errors["retailer"] = "Retailer categories must belong to a retailer."

        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return f"{self.name} ({self.scope})"


# =====================================================
# EXPENSE VENDOR
# =====================================================

class ExpenseVendor(models.Model):

    SCOPE_CHOICES = (("platform", "Platform"), ("retailer", "Retailer"))

    scope = models.CharField(max_length=20, choices=SCOPE_CHOICES)
    retailer = models.ForeignKey("accounts.Retailer", on_delete=models.CASCADE, related_name="expense_vendors", null=True, blank=True)
    name = models.CharField(max_length=200)
    contact_person = models.CharField(max_length=150, blank=True, null=True)
    phone = models.CharField(max_length=20, blank=True, null=True)
    email = models.EmailField(blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    gstin = models.CharField(max_length=20, blank=True, null=True)
    notes = models.TextField(blank=True, null=True)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_expense_vendors")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(fields=["retailer", "name"], condition=Q(scope="retailer"), name="unique_retailer_expense_vendor"),
            models.UniqueConstraint(fields=["name"], condition=Q(scope="platform"), name="unique_platform_expense_vendor"),
            models.CheckConstraint(condition=Q(scope="platform", retailer__isnull=True) | Q(scope="retailer", retailer__isnull=False), name="expense_vendor_scope_valid"),
            models.CheckConstraint(condition=Q(scope__in=["platform", "retailer"]), name="expense_vendor_scope_choice_valid"),
        ]
        indexes = [
            models.Index(fields=["scope", "is_active"], name="expense_vendor_scope_idx"),
            models.Index(fields=["retailer", "is_active"], name="expense_vendor_retailer_idx"),
        ]

    def clean(self):
        errors = {}

        if self.scope not in dict(self.SCOPE_CHOICES):
            errors["scope"] = "Invalid vendor scope."

        if self.scope == "platform" and self.retailer_id:
            errors["retailer"] = "Platform vendors cannot belong to a retailer."

        if self.scope == "retailer" and not self.retailer_id:
            errors["retailer"] = "Retailer is required for retailer vendors."

        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return self.name


# =====================================================
# EXPENSE
# =====================================================

class Expense(models.Model):

    SCOPE_CHOICES = (("platform", "Platform"), ("retailer", "Retailer"))

    STATUS_CHOICES = (
        ("draft", "Draft"),
        ("pending_approval", "Pending Approval"),
        ("approved", "Approved"),
        ("rejected", "Rejected"),
        ("partially_paid", "Partially Paid"),
        ("paid", "Paid"),
        ("cancelled", "Cancelled"),
    )

    PAYMENT_METHOD_CHOICES = (
        ("cash", "Cash"),
        ("upi", "UPI"),
        ("card", "Card"),
        ("bank_transfer", "Bank Transfer"),
        ("cheque", "Cheque"),
        ("other", "Other"),
    )

    REIMBURSEMENT_STATUS_CHOICES = (
        ("not_applicable", "Not Applicable"),
        ("pending", "Pending"),
        ("partially_reimbursed", "Partially Reimbursed"),
        ("reimbursed", "Reimbursed"),
    )

    scope = models.CharField(max_length=20, choices=SCOPE_CHOICES)
    retailer = models.ForeignKey("accounts.Retailer", on_delete=models.PROTECT, related_name="expenses", null=True, blank=True)
    branch = models.ForeignKey("branches.Branch", on_delete=models.PROTECT, related_name="expenses", null=True, blank=True)
    category = models.ForeignKey(ExpenseCategory, on_delete=models.PROTECT, related_name="expenses")
    vendor = models.ForeignKey(ExpenseVendor, on_delete=models.PROTECT, related_name="expenses", null=True, blank=True)
    expense_number = models.CharField(max_length=50)
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, null=True)
    expense_date = models.DateField(default=timezone.localdate)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    tax_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    gst_rate = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    tds_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    payment_method = models.CharField(max_length=30, choices=PAYMENT_METHOD_CHOICES, default="cash")
    payment_reference = models.CharField(max_length=150, blank=True, null=True)
    vendor_name = models.CharField(max_length=200, blank=True, null=True)
    invoice_number = models.CharField(max_length=100, blank=True, null=True)
    is_reimbursement = models.BooleanField(default=False)
    reimbursement_to = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="expense_reimbursements")
    reimbursement_status = models.CharField(max_length=30, choices=REIMBURSEMENT_STATUS_CHOICES, default="not_applicable")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="draft")
    notes = models.TextField(blank=True, null=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="created_expenses")
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="approved_expenses")
    approved_at = models.DateTimeField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    rejected_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="rejected_expenses")
    rejected_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True, null=True)
    cancelled_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="cancelled_expenses")
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancellation_reason = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-expense_date", "-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["expense_number"], condition=Q(scope="platform"), name="unique_platform_expense_number"),
            models.UniqueConstraint(fields=["retailer", "expense_number"], condition=Q(scope="retailer"), name="unique_retailer_expense_number"),
            models.CheckConstraint(condition=Q(scope__in=["platform", "retailer"]), name="expense_scope_choice_valid"),
            models.CheckConstraint(condition=Q(status__in=["draft", "pending_approval", "approved", "rejected", "partially_paid", "paid", "cancelled"]), name="expense_status_choice_valid"),
            models.CheckConstraint(condition=Q(amount__gt=0), name="expense_amount_positive"),
            models.CheckConstraint(condition=Q(tax_amount__gte=0), name="expense_tax_non_negative"),
            models.CheckConstraint(condition=Q(gst_rate__gte=0), name="expense_gst_rate_non_negative"),
            models.CheckConstraint(condition=Q(tds_amount__gte=0), name="expense_tds_non_negative"),
            models.CheckConstraint(condition=Q(scope="platform", retailer__isnull=True, branch__isnull=True) | Q(scope="retailer", retailer__isnull=False), name="expense_scope_valid"),
            models.CheckConstraint(condition=Q(is_reimbursement=False, reimbursement_to__isnull=True) | Q(is_reimbursement=True, reimbursement_to__isnull=False), name="expense_reimbursement_valid"),
        ]
        indexes = [
            models.Index(fields=["scope", "expense_date"], name="expense_scope_date_idx"),
            models.Index(fields=["retailer", "expense_date"], name="expense_retailer_date_idx"),
            models.Index(fields=["branch", "expense_date"], name="expense_branch_date_idx"),
            models.Index(fields=["scope", "status"], name="expense_scope_status_idx"),
            models.Index(fields=["category", "expense_date"], name="expense_category_date_idx"),
            models.Index(fields=["vendor", "expense_date"], name="expense_vendor_date_idx"),
        ]

    @property
    def total_amount(self):
        return self.amount + self.tax_amount

    @property
    def net_payable_amount(self):
        return self.total_amount - self.tds_amount

    @property
    def paid_amount(self):
        if hasattr(self, "completed_payments"):
            return sum((payment.amount for payment in self.completed_payments), Decimal("0.00"))
        return self.payments.filter(status="completed").aggregate(total=Sum("amount"))["total"] or Decimal("0.00")

    @property
    def remaining_amount(self):
        return max(self.net_payable_amount - self.paid_amount, Decimal("0.00"))

    def clean(self):
        errors = {}

        if self.scope not in dict(self.SCOPE_CHOICES):
            errors["scope"] = "Invalid expense scope."

        if self.status not in dict(self.STATUS_CHOICES):
            errors["status"] = "Invalid expense status."

        if self.scope == "platform":
            if self.retailer_id or self.branch_id:
                errors["scope"] = "Platform expenses cannot belong to a retailer or branch."

        elif self.scope == "retailer":
            if not self.retailer_id:
                errors["retailer"] = "Retailer is required for retailer expenses."
            if self.branch_id and self.retailer_id and self.branch.retailer_id != self.retailer_id:
                errors["branch"] = "Branch must belong to the selected retailer."

        if self.category_id:
            if self.scope and self.category.scope != self.scope:
                errors["category"] = "Category scope must match expense scope."
            elif self.scope == "retailer" and self.category.retailer_id != self.retailer_id:
                errors["category"] = "Category must belong to the selected retailer."

        if self.vendor_id:
            if self.vendor.scope != self.scope:
                errors["vendor"] = "Vendor scope must match expense scope."
            elif self.scope == "retailer" and self.vendor.retailer_id != self.retailer_id:
                errors["vendor"] = "Vendor must belong to the selected retailer."

        if self.amount is not None and self.amount <= 0:
            errors["amount"] = "Amount must be greater than zero."

        if self.tax_amount is not None and self.tax_amount < 0:
            errors["tax_amount"] = "Tax amount cannot be negative."

        if self.gst_rate is not None and self.gst_rate < 0:
            errors["gst_rate"] = "GST rate cannot be negative."

        if self.tds_amount is not None and self.tds_amount < 0:
            errors["tds_amount"] = "TDS amount cannot be negative."

        if self.tds_amount is not None and self.tds_amount > self.total_amount:
            errors["tds_amount"] = "TDS cannot exceed the total expense amount."

        if self.is_reimbursement and not self.reimbursement_to_id:
            errors["reimbursement_to"] = "Select the employee to reimburse."

        if not self.is_reimbursement and self.reimbursement_to_id:
            errors["reimbursement_to"] = "Reimbursement recipient is only allowed for reimbursement expenses."

        if self.status == "cancelled" and not self.cancellation_reason:
            errors["cancellation_reason"] = "Cancellation reason is required."

        if self.status == "rejected" and not self.rejection_reason:
            errors["rejection_reason"] = "Rejection reason is required."

        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return f"{self.expense_number} - {self.title}"


# =====================================================
# EXPENSE ATTACHMENT
# =====================================================



@deconstructible
class BillStorage(FileSystemStorage):
    def __init__(self):
        super().__init__(location=settings.BASE_DIR / "private_bills")

    def url(self, name):
        return f"/expenses/bills/{self.get_valid_name(name.split('/')[-1])}/"


class ExpenseAttachment(models.Model):

    expense = models.ForeignKey(Expense, on_delete=models.PROTECT, related_name="attachments")
    file = models.FileField(storage=BillStorage(), upload_to="expenses/attachments/%Y/%m/")
    file_name = models.CharField(max_length=255, blank=True)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="uploaded_expense_attachments")
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-uploaded_at"]
        indexes = [
            models.Index(fields=["expense", "uploaded_at"], name="expense_attach_date_idx"),
        ]

    def clean(self):
        errors = {}

        if not self.expense_id:
            errors["expense"] = "An expense is required for this attachment."

        if self.file and self.file.size > 10 * 1024 * 1024:
            errors["file"] = "Attachment size cannot exceed 10 MB."

        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return self.file_name or (self.file.name if self.file else "Expense Attachment")


# =====================================================
# EXPENSE APPROVAL HISTORY
# =====================================================

class ExpenseApproval(models.Model):

    ACTION_CHOICES = (("approved", "Approved"), ("rejected", "Rejected"))

    expense = models.ForeignKey(Expense, on_delete=models.PROTECT, related_name="approval_history")
    action = models.CharField(max_length=20, choices=ACTION_CHOICES)
    acted_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="expense_approval_actions")
    comments = models.TextField(blank=True, null=True)
    acted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-acted_at"]
        indexes = [
            models.Index(fields=["expense", "acted_at"], name="expense_approval_date_idx"),
            models.Index(fields=["action", "acted_at"], name="expense_approval_action_idx"),
        ]

    def __str__(self):
        return f"{self.expense.expense_number} - {self.action}"


# =====================================================
# EXPENSE PAYMENT
# =====================================================

class ExpensePayment(models.Model):

    STATUS_CHOICES = (("completed", "Completed"), ("reversed", "Reversed"))

    expense = models.ForeignKey(Expense, on_delete=models.PROTECT, related_name="payments")
    payment_number = models.CharField(max_length=50, unique=True)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    payment_date = models.DateField(default=timezone.localdate)
    payment_method = models.CharField(max_length=30, choices=Expense.PAYMENT_METHOD_CHOICES)
    payment_reference = models.CharField(max_length=150, blank=True, null=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="completed")
    paid_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="expense_payments_made")
    notes = models.TextField(blank=True, null=True)
    reversed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="reversed_expense_payments")
    reversed_at = models.DateTimeField(null=True, blank=True)
    reversal_reason = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-payment_date", "-created_at"]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="expense_payment_amount_positive"),
            models.CheckConstraint(condition=Q(status__in=["completed", "reversed"]), name="expense_payment_status_valid"),
        ]
        indexes = [
            models.Index(fields=["expense", "payment_date"], name="expense_payment_date_idx"),
            models.Index(fields=["status", "payment_date"], name="expense_payment_status_idx"),
        ]

    def clean(self):
        errors = {}

        if self.amount is not None and self.amount <= 0:
            errors["amount"] = "Payment amount must be greater than zero."

        if self.status == "reversed" and not self.reversal_reason:
            errors["reversal_reason"] = "A reversal reason is required."

        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return f"{self.payment_number} - {self.amount}"


# =====================================================
# EXPENSE AUDIT HISTORY
# =====================================================

class ExpenseAuditLog(models.Model):

    ACTION_CHOICES = (
        ("created", "Created"),
        ("updated", "Updated"),
        ("submitted", "Submitted for Approval"),
        ("approved", "Approved"),
        ("rejected", "Rejected"),
        ("payment_added", "Payment Added"),
        ("payment_reversed", "Payment Reversed"),
        ("cancelled", "Cancelled"),
        ("attachment_added", "Attachment Added"),
        ("attachment_removed", "Attachment Removed"),
        ("reimbursement_updated", "Reimbursement Updated"),
    )

    expense = models.ForeignKey(Expense, on_delete=models.PROTECT, related_name="audit_logs")
    action = models.CharField(max_length=30, choices=ACTION_CHOICES)
    performed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="expense_audit_actions")
    description = models.TextField(blank=True, null=True)
    old_values = models.JSONField(default=dict, blank=True)
    new_values = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["expense", "created_at"], name="expense_audit_date_idx"),
            models.Index(fields=["action", "created_at"], name="expense_audit_action_idx"),
        ]

    def __str__(self):
        return f"{self.expense.expense_number} - {self.action}"


# =====================================================
# RECURRING EXPENSE
# =====================================================

class RecurringExpense(models.Model):

    SCOPE_CHOICES = (("platform", "Platform"), ("retailer", "Retailer"))
    FREQUENCY_CHOICES = (("weekly", "Weekly"), ("monthly", "Monthly"), ("quarterly", "Quarterly"), ("yearly", "Yearly"))

    scope = models.CharField(max_length=20, choices=SCOPE_CHOICES)
    retailer = models.ForeignKey("accounts.Retailer", on_delete=models.CASCADE, related_name="recurring_expenses", null=True, blank=True)
    branch = models.ForeignKey("branches.Branch", on_delete=models.PROTECT, related_name="recurring_expenses", null=True, blank=True)
    category = models.ForeignKey(ExpenseCategory, on_delete=models.PROTECT, related_name="recurring_expenses")
    vendor = models.ForeignKey(ExpenseVendor, on_delete=models.PROTECT, related_name="recurring_expenses", null=True, blank=True)
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, null=True)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    tax_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    frequency = models.CharField(max_length=20, choices=FREQUENCY_CHOICES)
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    next_run_date = models.DateField()
    last_generated_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="created_recurring_expenses")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["next_run_date"]
        constraints = [
            models.CheckConstraint(condition=Q(scope="platform", retailer__isnull=True, branch__isnull=True) | Q(scope="retailer", retailer__isnull=False), name="recurring_expense_scope_valid"),
            models.CheckConstraint(condition=Q(amount__gt=0), name="recurring_expense_amount_positive"),
            models.CheckConstraint(condition=Q(tax_amount__gte=0), name="recurring_expense_tax_valid"),
            models.CheckConstraint(condition=Q(frequency__in=["weekly", "monthly", "quarterly", "yearly"]), name="recurring_expense_frequency_valid"),
        ]
        indexes = [
            models.Index(fields=["scope", "next_run_date"], name="recurring_expense_run_idx"),
            models.Index(fields=["retailer", "is_active"], name="recurring_expense_retailer_idx"),
        ]

    def clean(self):
        errors = {}

        if self.scope == "platform" and (self.retailer_id or self.branch_id):
            errors["scope"] = "Platform recurring expenses cannot belong to a retailer or branch."

        if self.scope == "retailer":
            if not self.retailer_id:
                errors["retailer"] = "Retailer is required."
            if self.branch_id and self.retailer_id and self.branch.retailer_id != self.retailer_id:
                errors["branch"] = "Branch must belong to the selected retailer."

        if self.category_id and self.scope:
            if self.category.scope != self.scope:
                errors["category"] = "Category scope must match recurring expense scope."
            elif self.scope == "retailer" and self.category.retailer_id != self.retailer_id:
                errors["category"] = "Category must belong to the selected retailer."

        if self.vendor_id:
            if self.vendor.scope != self.scope:
                errors["vendor"] = "Vendor scope must match recurring expense scope."
            elif self.scope == "retailer" and self.vendor.retailer_id != self.retailer_id:
                errors["vendor"] = "Vendor must belong to the selected retailer."

        if self.end_date and self.end_date < self.start_date:
            errors["end_date"] = "End date cannot be earlier than start date."

        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return self.title


# =====================================================
# EXPENSE BUDGET
# =====================================================

class ExpenseBudget(models.Model):

    SCOPE_CHOICES = (("platform", "Platform"), ("retailer", "Retailer"))
    PERIOD_CHOICES = (("monthly", "Monthly"), ("yearly", "Yearly"))

    scope = models.CharField(max_length=20, choices=SCOPE_CHOICES)
    retailer = models.ForeignKey("accounts.Retailer", on_delete=models.CASCADE, related_name="expense_budgets", null=True, blank=True)
    branch = models.ForeignKey("branches.Branch", on_delete=models.PROTECT, related_name="expense_budgets", null=True, blank=True)
    category = models.ForeignKey(ExpenseCategory, on_delete=models.PROTECT, related_name="budgets", null=True, blank=True)
    period = models.CharField(max_length=20, choices=PERIOD_CHOICES)
    year = models.PositiveSmallIntegerField()
    month = models.PositiveSmallIntegerField(null=True, blank=True)
    budget_amount = models.DecimalField(max_digits=14, decimal_places=2)
    alert_threshold = models.PositiveSmallIntegerField(default=80)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="created_expense_budgets")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-year", "-month"]
        constraints = [
            models.CheckConstraint(condition=Q(scope="platform", retailer__isnull=True, branch__isnull=True) | Q(scope="retailer", retailer__isnull=False), name="expense_budget_scope_valid"),
            models.CheckConstraint(condition=Q(budget_amount__gt=0), name="expense_budget_amount_positive"),
            models.CheckConstraint(condition=Q(alert_threshold__gte=1, alert_threshold__lte=100), name="expense_budget_alert_valid"),
            models.CheckConstraint(condition=Q(period="monthly", month__gte=1, month__lte=12) | Q(period="yearly", month__isnull=True), name="expense_budget_period_valid"),
        ]
        indexes = [
            models.Index(fields=["scope", "year", "month"], name="expense_budget_period_idx"),
            models.Index(fields=["retailer", "branch", "year"], name="expense_budget_owner_idx"),
        ]

    def clean(self):
        errors = {}

        if self.scope == "platform" and (self.retailer_id or self.branch_id):
            errors["scope"] = "Platform budgets cannot belong to a retailer or branch."

        if self.scope == "retailer":
            if not self.retailer_id:
                errors["retailer"] = "Retailer is required."
            if self.branch_id and self.retailer_id and self.branch.retailer_id != self.retailer_id:
                errors["branch"] = "Branch must belong to the selected retailer."

        if self.category_id:
            if self.category.scope != self.scope:
                errors["category"] = "Category scope must match budget scope."
            elif self.scope == "retailer" and self.category.retailer_id != self.retailer_id:
                errors["category"] = "Category must belong to the selected retailer."

        if self.period == "monthly" and (not self.month or self.month < 1 or self.month > 12):
            errors["month"] = "A valid month is required for monthly budgets."

        if self.period == "yearly" and self.month is not None:
            errors["month"] = "Yearly budgets must not have a month."

        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return f"{self.scope} budget - {self.year}"


# =====================================================
# EXPENSE PAYMENT REIMBURSEMENT HISTORY
# =====================================================

class ExpenseReimbursement(models.Model):

    STATUS_CHOICES = (("pending", "Pending"), ("paid", "Paid"), ("cancelled", "Cancelled"))

    expense = models.ForeignKey(Expense, on_delete=models.PROTECT, related_name="reimbursements")
    employee = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="received_expense_reimbursements")
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")
    paid_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="processed_expense_reimbursements")
    paid_at = models.DateTimeField(null=True, blank=True)
    payment_reference = models.CharField(max_length=150, blank=True, null=True)
    notes = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="expense_reimbursement_amount_positive"),
            models.CheckConstraint(condition=Q(status__in=["pending", "paid", "cancelled"]), name="expense_reimbursement_status_valid"),
        ]
        indexes = [
            models.Index(fields=["expense", "status"], name="expense_reimburse_status_idx"),
            models.Index(fields=["employee", "created_at"], name="expense_reimburse_employee_idx"),
        ]

    def clean(self):
        errors = {}

        if self.amount is not None and self.amount <= 0:
            errors["amount"] = "Reimbursement amount must be greater than zero."

        if self.expense_id and not self.expense.is_reimbursement:
            errors["expense"] = "Reimbursement records can only be created for reimbursement expenses."

        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return f"{self.expense.expense_number} - {self.amount}"
