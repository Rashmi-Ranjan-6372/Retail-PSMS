from django.contrib import admin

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
# EXPENSE CATEGORY ADMIN
# ==========================================================


@admin.register(ExpenseCategory)
class ExpenseCategoryAdmin(admin.ModelAdmin):

    list_display = (
        "id",
        "name",
        "scope",
        "retailer",
        "is_active",
        "created_by",
        "created_at",
    )

    list_filter = (
        "scope",
        "is_active",
        "created_at",
    )

    search_fields = (
        "name",
        "description",
        "retailer__name",
    )

    readonly_fields = (
        "created_at",
        "updated_at",
    )

    list_select_related = (
        "retailer",
        "created_by",
    )

    ordering = ("scope", "name")


# ==========================================================
# EXPENSE VENDOR ADMIN
# ==========================================================


@admin.register(ExpenseVendor)
class ExpenseVendorAdmin(admin.ModelAdmin):

    list_display = (
        "id",
        "name",
        "scope",
        "retailer",
        "contact_person",
        "phone",
        "email",
        "gstin",
        "is_active",
        "created_at",
    )

    list_filter = (
        "scope",
        "is_active",
        "created_at",
    )

    search_fields = (
        "name",
        "contact_person",
        "phone",
        "email",
        "gstin",
        "retailer__name",
    )

    readonly_fields = (
        "created_at",
        "updated_at",
    )

    list_select_related = (
        "retailer",
        "created_by",
    )

    ordering = ("name",)


# ==========================================================
# EXPENSE ATTACHMENT INLINE
# ==========================================================


class ExpenseAttachmentInline(admin.TabularInline):

    model = ExpenseAttachment
    extra = 0
    fields = (
        "file",
        "file_name",
        "uploaded_by",
        "uploaded_at",
    )

    readonly_fields = ("uploaded_at",)


# ==========================================================
# EXPENSE APPROVAL INLINE
# ==========================================================


class ExpenseApprovalInline(admin.TabularInline):

    model = ExpenseApproval
    extra = 0
    can_delete = False

    fields = (
        "action",
        "acted_by",
        "comments",
        "acted_at",
    )

    readonly_fields = (
        "action",
        "acted_by",
        "comments",
        "acted_at",
    )


# ==========================================================
# EXPENSE PAYMENT INLINE
# ==========================================================


class ExpensePaymentInline(admin.TabularInline):

    model = ExpensePayment
    extra = 0
    can_delete = False

    fields = (
        "payment_number",
        "amount",
        "payment_date",
        "payment_method",
        "payment_reference",
        "status",
        "paid_by",
        "created_at",
    )

    readonly_fields = (
        "payment_number",
        "amount",
        "payment_date",
        "payment_method",
        "payment_reference",
        "status",
        "paid_by",
        "created_at",
    )


# ==========================================================
# EXPENSE REIMBURSEMENT INLINE
# ==========================================================


class ExpenseReimbursementInline(admin.TabularInline):

    model = ExpenseReimbursement
    extra = 0

    fields = (
        "employee",
        "amount",
        "status",
        "paid_by",
        "paid_at",
        "payment_reference",
        "created_at",
    )

    readonly_fields = ("created_at",)


# ==========================================================
# EXPENSE AUDIT INLINE
# ==========================================================


class ExpenseAuditLogInline(admin.TabularInline):

    model = ExpenseAuditLog
    extra = 0
    can_delete = False

    fields = (
        "action",
        "performed_by",
        "description",
        "ip_address",
        "created_at",
    )

    readonly_fields = (
        "action",
        "performed_by",
        "description",
        "ip_address",
        "created_at",
    )


# ==========================================================
# EXPENSE ADMIN
# ==========================================================


@admin.register(Expense)
class ExpenseAdmin(admin.ModelAdmin):

    list_display = (
        "id",
        "expense_number",
        "title",
        "scope",
        "retailer",
        "branch",
        "category",
        "amount",
        "total_amount_display",
        "paid_amount_display",
        "remaining_amount_display",
        "status",
        "expense_date",
        "created_by",
    )

    list_filter = (
        "scope",
        "status",
        "payment_method",
        "is_reimbursement",
        "reimbursement_status",
        "expense_date",
        "created_at",
    )

    search_fields = (
        "expense_number",
        "title",
        "description",
        "vendor_name",
        "invoice_number",
        "payment_reference",
        "retailer__name",
        "branch__name",
        "category__name",
        "vendor__name",
    )

    readonly_fields = (
        "status",
        "total_amount_display",
        "net_payable_amount_display",
        "paid_amount_display",
        "remaining_amount_display",
        "approved_at",
        "paid_at",
        "rejected_at",
        "cancelled_at",
        "created_at",
        "updated_at",
    )

    list_select_related = (
        "retailer",
        "branch",
        "category",
        "vendor",
        "created_by",
        "approved_by",
        "rejected_by",
        "cancelled_by",
        "reimbursement_to",
    )

    date_hierarchy = "expense_date"

    ordering = ("-expense_date", "-created_at")

    inlines = (
        ExpenseAttachmentInline,
        ExpenseApprovalInline,
        ExpensePaymentInline,
        ExpenseReimbursementInline,
        ExpenseAuditLogInline,
    )

    fieldsets = (
        (
            "Expense Information",
            {
                "fields": (
                    "scope",
                    "retailer",
                    "branch",
                    "expense_number",
                    "title",
                    "description",
                    "expense_date",
                    "category",
                    "vendor",
                )
            },
        ),
        (
            "Financial Details",
            {
                "fields": (
                    "amount",
                    "tax_amount",
                    "gst_rate",
                    "tds_amount",
                    "total_amount_display",
                    "net_payable_amount_display",
                    "paid_amount_display",
                    "remaining_amount_display",
                )
            },
        ),
        (
            "Payment Information",
            {
                "fields": (
                    "payment_method",
                    "payment_reference",
                    "vendor_name",
                    "invoice_number",
                )
            },
        ),
        (
            "Reimbursement Information",
            {
                "fields": (
                    "is_reimbursement",
                    "reimbursement_to",
                    "reimbursement_status",
                )
            },
        ),
        (
            "Approval Information",
            {
                "fields": (
                    "status",
                    "approved_by",
                    "approved_at",
                    "rejected_by",
                    "rejected_at",
                    "rejection_reason",
                )
            },
        ),
        (
            "Cancellation Information",
            {
                "fields": (
                    "cancelled_by",
                    "cancelled_at",
                    "cancellation_reason",
                )
            },
        ),
        (
            "Additional Information",
            {
                "fields": (
                    "notes",
                    "created_by",
                    "created_at",
                    "updated_at",
                )
            },
        ),
    )

    @admin.display(description="Total Amount")
    def total_amount_display(self, obj):
        return obj.total_amount if obj.pk else "-"

    @admin.display(description="Net Payable")
    def net_payable_amount_display(self, obj):
        return obj.net_payable_amount if obj.pk else "-"

    @admin.display(description="Paid Amount")
    def paid_amount_display(self, obj):
        return obj.paid_amount if obj.pk else "-"

    @admin.display(description="Remaining Amount")
    def remaining_amount_display(self, obj):
        return obj.remaining_amount if obj.pk else "-"


# ==========================================================
# EXPENSE APPROVAL ADMIN
# ==========================================================


@admin.register(ExpenseApproval)
class ExpenseApprovalAdmin(admin.ModelAdmin):

    list_display = (
        "id",
        "expense",
        "action",
        "acted_by",
        "acted_at",
    )

    list_filter = (
        "action",
        "acted_at",
    )

    search_fields = (
        "expense__expense_number",
        "expense__title",
        "acted_by__username",
        "comments",
    )

    readonly_fields = (
        "expense",
        "action",
        "acted_by",
        "comments",
        "acted_at",
    )

    list_select_related = (
        "expense",
        "acted_by",
    )

    date_hierarchy = "acted_at"


# ==========================================================
# EXPENSE PAYMENT ADMIN
# ==========================================================


@admin.register(ExpensePayment)
class ExpensePaymentAdmin(admin.ModelAdmin):

    list_display = (
        "id",
        "payment_number",
        "expense",
        "amount",
        "payment_date",
        "payment_method",
        "status",
        "paid_by",
        "created_at",
    )

    list_filter = (
        "status",
        "payment_method",
        "payment_date",
        "created_at",
    )

    search_fields = (
        "payment_number",
        "expense__expense_number",
        "expense__title",
        "payment_reference",
        "paid_by__username",
    )

    readonly_fields = ("created_at",)

    list_select_related = (
        "expense",
        "paid_by",
        "reversed_by",
    )

    date_hierarchy = "payment_date"


# ==========================================================
# EXPENSE ATTACHMENT ADMIN
# ==========================================================


@admin.register(ExpenseAttachment)
class ExpenseAttachmentAdmin(admin.ModelAdmin):

    list_display = (
        "id",
        "expense",
        "file_name",
        "file",
        "uploaded_by",
        "uploaded_at",
    )

    list_filter = ("uploaded_at",)

    search_fields = (
        "expense__expense_number",
        "expense__title",
        "file_name",
        "uploaded_by__username",
    )

    readonly_fields = ("uploaded_at",)

    list_select_related = (
        "expense",
        "uploaded_by",
    )

    date_hierarchy = "uploaded_at"


# ==========================================================
# EXPENSE AUDIT LOG ADMIN
# ==========================================================


@admin.register(ExpenseAuditLog)
class ExpenseAuditLogAdmin(admin.ModelAdmin):

    list_display = (
        "id",
        "expense",
        "action",
        "performed_by",
        "ip_address",
        "created_at",
    )

    list_filter = (
        "action",
        "created_at",
    )

    search_fields = (
        "expense__expense_number",
        "expense__title",
        "performed_by__username",
        "description",
        "ip_address",
    )

    readonly_fields = (
        "expense",
        "action",
        "performed_by",
        "description",
        "old_values",
        "new_values",
        "ip_address",
        "created_at",
    )

    list_select_related = (
        "expense",
        "performed_by",
    )

    date_hierarchy = "created_at"


# ==========================================================
# RECURRING EXPENSE ADMIN
# ==========================================================


@admin.register(RecurringExpense)
class RecurringExpenseAdmin(admin.ModelAdmin):

    list_display = (
        "id",
        "title",
        "scope",
        "retailer",
        "branch",
        "category",
        "amount",
        "frequency",
        "start_date",
        "next_run_date",
        "is_active",
    )

    list_filter = (
        "scope",
        "frequency",
        "is_active",
        "next_run_date",
    )

    search_fields = (
        "title",
        "description",
        "retailer__name",
        "branch__name",
        "category__name",
        "vendor__name",
    )

    readonly_fields = (
        "last_generated_date",
        "created_at",
        "updated_at",
    )

    list_select_related = (
        "retailer",
        "branch",
        "category",
        "vendor",
        "created_by",
    )

    date_hierarchy = "next_run_date"

    ordering = ("next_run_date",)


# ==========================================================
# EXPENSE BUDGET ADMIN
# ==========================================================


@admin.register(ExpenseBudget)
class ExpenseBudgetAdmin(admin.ModelAdmin):

    list_display = (
        "id",
        "scope",
        "retailer",
        "branch",
        "category",
        "period",
        "year",
        "month",
        "budget_amount",
        "alert_threshold",
        "is_active",
    )

    list_filter = (
        "scope",
        "period",
        "year",
        "is_active",
    )

    search_fields = (
        "retailer__name",
        "branch__name",
        "category__name",
    )

    readonly_fields = (
        "created_at",
        "updated_at",
    )

    list_select_related = (
        "retailer",
        "branch",
        "category",
        "created_by",
    )

    ordering = ("-year", "-month")


# ==========================================================
# EXPENSE REIMBURSEMENT ADMIN
# ==========================================================


@admin.register(ExpenseReimbursement)
class ExpenseReimbursementAdmin(admin.ModelAdmin):

    list_display = (
        "id",
        "expense",
        "employee",
        "amount",
        "status",
        "paid_by",
        "paid_at",
        "payment_reference",
        "created_at",
    )

    list_filter = (
        "status",
        "created_at",
        "paid_at",
    )

    search_fields = (
        "expense__expense_number",
        "expense__title",
        "employee__username",
        "paid_by__username",
        "payment_reference",
    )

    readonly_fields = (
        "created_at",
        "updated_at",
    )

    list_select_related = (
        "expense",
        "employee",
        "paid_by",
    )

    date_hierarchy = "created_at"
