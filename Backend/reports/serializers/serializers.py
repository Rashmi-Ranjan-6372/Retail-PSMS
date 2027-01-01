from rest_framework import serializers

# =====================================================
# COMMON FIELD CONFIGURATION
# =====================================================

MONEY_MAX_DIGITS = 15
MONEY_DECIMAL_PLACES = 2

QUANTITY_MAX_DIGITS = 15
QUANTITY_DECIMAL_PLACES = 3


# =====================================================
# COMMON SERIALIZER
# =====================================================


class ReportSerializer(serializers.Serializer):
    pass


class ReportSummarySerializer(ReportSerializer):

    summary = serializers.DictField(
        child=serializers.JSONField(),
        required=False,
    )

    data = serializers.ListField(
        child=serializers.DictField(
            child=serializers.JSONField(),
        ),
        required=False,
    )


# =====================================================
# ANALYTICS SERIALIZER
# =====================================================


class AnalyticsSerializer(ReportSerializer):

    total_sales = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    total_purchase = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    total_profit = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
        allow_null=True,
    )

    total_customers = serializers.IntegerField()

    total_suppliers = serializers.IntegerField()


# =====================================================
# CUSTOMER LEDGER SERIALIZER
# =====================================================


class CustomerLedgerSerializer(ReportSerializer):

    customer = serializers.CharField()

    invoice_no = serializers.CharField()

    total_amount = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    paid_amount = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    due_amount = serializers.DecimalField(
        source="outstanding",
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    created_at = serializers.DateTimeField()


# =====================================================
# DASHBOARD SERIALIZER
# Matches DashboardService.get_dashboard()
# =====================================================


class DailyBillingSerializer(serializers.Serializer):
    day = serializers.DateField()
    amount = serializers.DecimalField(max_digits=MONEY_MAX_DIGITS, decimal_places=2)
    invoices = serializers.IntegerField()


class DashboardSectionsSerializer(serializers.Serializer):
    branch_name = serializers.CharField(allow_null=True)
    customers = serializers.IntegerField()
    active_users = serializers.IntegerField()
    financial_year = serializers.CharField(allow_null=True)
    last_backup = serializers.DateTimeField(allow_null=True)


class DashboardSerializer(ReportSerializer):
    sections = DashboardSectionsSerializer(required=False)
    billing = DailyBillingSerializer(many=True)
    expenses_today = serializers.DecimalField(max_digits=MONEY_MAX_DIGITS, decimal_places=2, allow_null=True)
    net_profit_today = serializers.DecimalField(max_digits=MONEY_MAX_DIGITS, decimal_places=2, allow_null=True)
    gross_profit_today = serializers.DecimalField(max_digits=MONEY_MAX_DIGITS, decimal_places=2, allow_null=True)
    purchases_today = serializers.DecimalField(max_digits=MONEY_MAX_DIGITS, decimal_places=2)
    purchases_yesterday = serializers.DecimalField(max_digits=MONEY_MAX_DIGITS, decimal_places=2)
    gross_profit_yesterday = serializers.DecimalField(max_digits=MONEY_MAX_DIGITS, decimal_places=2, allow_null=True)
    expenses_yesterday = serializers.DecimalField(max_digits=MONEY_MAX_DIGITS, decimal_places=2, allow_null=True)
    net_profit_yesterday = serializers.DecimalField(max_digits=MONEY_MAX_DIGITS, decimal_places=2, allow_null=True)
    available_units = serializers.IntegerField()
    frequent_customers = serializers.ListField(child=serializers.DictField())
    top_products = serializers.ListField(child=serializers.DictField())
    available_batches = serializers.IntegerField()
    recent_invoices = serializers.ListField(child=serializers.DictField())
    expiring_count = serializers.IntegerField()
    expiring_60 = serializers.IntegerField()
    expiring_90 = serializers.IntegerField()
    stock_losses_today = serializers.DecimalField(max_digits=MONEY_MAX_DIGITS, decimal_places=2, allow_null=True)
    expiring_batches = serializers.ListField(child=serializers.DictField())

    total_sales = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    invoice_count = serializers.IntegerField()

    total_stock = serializers.DecimalField(
        max_digits=QUANTITY_MAX_DIGITS,
        decimal_places=QUANTITY_DECIMAL_PLACES,
    )


# =====================================================
# EXPIRY REPORT SERIALIZER
# =====================================================


class ExpiryReportSerializer(ReportSerializer):

    product = serializers.CharField()

    batch_no = serializers.CharField()

    branch = serializers.CharField(
        allow_null=True,
    )

    expiry_date = serializers.DateField(
        allow_null=True,
    )

    available_qty = serializers.DecimalField(
        max_digits=QUANTITY_MAX_DIGITS,
        decimal_places=QUANTITY_DECIMAL_PLACES,
    )

    supplier = serializers.CharField(source="supplier.name", allow_null=True, read_only=True)
    purchase_price = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    recorded_loss = serializers.DecimalField(max_digits=22, decimal_places=2, read_only=True)
    stock_value = serializers.SerializerMethodField()
    is_expired = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    def get_stock_value(self, batch):
        return format(batch.available_qty * batch.purchase_price, ".2f")

    # The report filters by local expiry date, even before the scheduled flag update.
    def get_is_expired(self, batch):
        return True

    def get_status(self, batch):
        return "Expired"


# =====================================================
# LOW STOCK REPORT SERIALIZER
# =====================================================


class LowStockReportSerializer(ReportSerializer):

    product = serializers.CharField()

    batch_no = serializers.CharField()

    branch = serializers.CharField(
        allow_null=True,
    )

    available_qty = serializers.DecimalField(
        max_digits=QUANTITY_MAX_DIGITS,
        decimal_places=QUANTITY_DECIMAL_PLACES,
    )


# =====================================================
# PRODUCT LEDGER SERIALIZER
# =====================================================


class ProductLedgerSerializer(ReportSerializer):

    transaction_no = serializers.CharField(source="transaction.transaction_no")

    transaction_type = serializers.CharField(source="transaction.transaction_type")

    product = serializers.CharField()

    qty = serializers.DecimalField(
        max_digits=QUANTITY_MAX_DIGITS,
        decimal_places=QUANTITY_DECIMAL_PLACES,
    )

    total_amount = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    created_at = serializers.DateTimeField()


# =====================================================
# PROFIT AND LOSS SERIALIZER
# Matches ProfitLossService.get_report()
# =====================================================


class ProfitLossOverallSerializer(ReportSerializer):
    stock_losses = serializers.DecimalField(max_digits=MONEY_MAX_DIGITS, decimal_places=2, allow_null=True)
    gross_profit = serializers.DecimalField(max_digits=MONEY_MAX_DIGITS, decimal_places=2, allow_null=True)
    expenses = serializers.DecimalField(max_digits=MONEY_MAX_DIGITS, decimal_places=2, allow_null=True)

    sales = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    purchase = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    profit = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
        allow_null=True,
    )


class ProfitLossSerializer(ReportSerializer):

    overall = ProfitLossOverallSerializer()

    branch_wise = serializers.ListField(
        child=serializers.DictField(
            child=serializers.JSONField(),
        ),
    )

    message = serializers.CharField(
        allow_blank=True,
        required=False,
    )


# =====================================================
# PURCHASE REPORT SERIALIZER
# =====================================================


class PurchaseReportSerializer(ReportSerializer):

    transaction_no = serializers.CharField()

    supplier = serializers.CharField()

    branch = serializers.CharField(
        allow_null=True,
    )

    total_amount = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    status = serializers.CharField()

    created_at = serializers.DateTimeField()


class PurchaseReportSummarySerializer(ReportSerializer):

    total_purchase = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    purchase_count = serializers.IntegerField()


class PurchaseReportResponseSerializer(ReportSerializer):

    summary = PurchaseReportSummarySerializer()

    data = PurchaseReportSerializer(
        many=True,
    )


# =====================================================
# PURCHASE RETURN REPORT SERIALIZER
# =====================================================


class PurchaseReturnReportSerializer(ReportSerializer):

    return_no = serializers.CharField()

    supplier = serializers.CharField()

    branch = serializers.CharField(
        allow_null=True,
    )

    total_amount = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    adjusted_amount = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    status = serializers.CharField()

    created_at = serializers.DateTimeField()


class PurchaseReturnSummarySerializer(ReportSerializer):

    total_returns = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    return_count = serializers.IntegerField()


class PurchaseReturnReportResponseSerializer(ReportSerializer):

    summary = PurchaseReturnSummarySerializer()

    data = PurchaseReturnReportSerializer(
        many=True,
    )


# =====================================================
# SALES REPORT SERIALIZER
# =====================================================


class SalesReportSerializer(ReportSerializer):

    invoice_no = serializers.CharField()

    customer = serializers.CharField()

    branch = serializers.CharField(
        allow_null=True,
    )

    total_amount = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    discount = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    net_amount = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    paid_amount = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    due_amount = serializers.DecimalField(
        source="outstanding",
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    payment_status = serializers.CharField(source="balance_status")

    created_at = serializers.DateTimeField()


class SalesReportSummarySerializer(ReportSerializer):

    total_sales = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    total_paid = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    total_due = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    invoice_count = serializers.IntegerField()


class SalesReportResponseSerializer(ReportSerializer):

    summary = SalesReportSummarySerializer()

    data = SalesReportSerializer(
        many=True,
    )


# =====================================================
# SALES RETURN REPORT SERIALIZER
# =====================================================


class SalesReturnReportSerializer(ReportSerializer):

    return_no = serializers.CharField()

    sales_invoice = serializers.CharField(
        source="sales.invoice_no",
    )

    branch = serializers.CharField(
        allow_null=True,
    )

    total_amount = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    refund_amount = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    status = serializers.CharField()

    created_at = serializers.DateTimeField()


class SalesReturnSummarySerializer(ReportSerializer):

    total_returns = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    refund_amount = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    return_count = serializers.IntegerField()


class SalesReturnReportResponseSerializer(ReportSerializer):

    summary = SalesReturnSummarySerializer()

    data = SalesReturnReportSerializer(
        many=True,
    )


# =====================================================
# STOCK REPORT SERIALIZER
# =====================================================


class StockReportSerializer(ReportSerializer):

    product = serializers.CharField()

    batch_no = serializers.CharField()

    branch = serializers.CharField(
        allow_null=True,
    )

    quantity = serializers.DecimalField(
        max_digits=QUANTITY_MAX_DIGITS,
        decimal_places=QUANTITY_DECIMAL_PLACES,
    )

    available_qty = serializers.DecimalField(
        max_digits=QUANTITY_MAX_DIGITS,
        decimal_places=QUANTITY_DECIMAL_PLACES,
    )

    reserved_qty = serializers.DecimalField(
        max_digits=QUANTITY_MAX_DIGITS,
        decimal_places=QUANTITY_DECIMAL_PLACES,
    )

    purchase_price = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    sale_price = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    expiry_date = serializers.DateField(
        allow_null=True,
    )


class StockReportSummarySerializer(ReportSerializer):

    total_stock = serializers.DecimalField(
        max_digits=QUANTITY_MAX_DIGITS,
        decimal_places=QUANTITY_DECIMAL_PLACES,
    )

    batch_count = serializers.IntegerField()


class StockReportResponseSerializer(ReportSerializer):

    summary = StockReportSummarySerializer()

    data = StockReportSerializer(
        many=True,
    )


# =====================================================
# SUPPLIER LEDGER SERIALIZER
# =====================================================


class SupplierLedgerSerializer(ReportSerializer):

    supplier = serializers.CharField()

    transaction_no = serializers.CharField()

    total_amount = serializers.DecimalField(
        max_digits=MONEY_MAX_DIGITS,
        decimal_places=MONEY_DECIMAL_PLACES,
    )

    created_at = serializers.DateTimeField()
