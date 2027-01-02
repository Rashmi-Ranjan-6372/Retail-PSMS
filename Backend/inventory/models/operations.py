from django.conf import settings
from django.db import models


class BranchRecord(models.Model):
    retailer = models.ForeignKey("accounts.Retailer", on_delete=models.PROTECT)
    branch = models.ForeignKey("branches.Branch", on_delete=models.PROTECT)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        abstract = True


class StockCount(BranchRecord):
    batch = models.ForeignKey("inventory.StockBatch", on_delete=models.PROTECT)
    expected = models.PositiveIntegerField()
    counted = models.PositiveIntegerField()
    adjustment = models.OneToOneField("inventory.StockAdjustment", null=True, on_delete=models.PROTECT)


class PurchaseOrder(BranchRecord):
    ordered_at = models.DateTimeField(null=True)
    received_at = models.DateTimeField(null=True)
    # Lines for one supplier share the first line's ID. Legacy orders use their own ID.
    order_number = models.PositiveBigIntegerField(null=True, blank=True, db_index=True)
    supplier = models.ForeignKey("masters.Supplier", on_delete=models.PROTECT)
    product = models.ForeignKey("masters.Product", on_delete=models.PROTECT)
    quantity = models.PositiveIntegerField()
    price = models.DecimalField(max_digits=12, decimal_places=2)
    loose = models.BooleanField(default=False)
    status = models.CharField(max_length=12, default="Draft")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["branch", "product", "loose"],
            condition=models.Q(status="Draft"), name="one_draft_per_stock_unit")]


class CashDay(BranchRecord):
    date = models.DateField()
    opening = models.DecimalField(max_digits=14, decimal_places=2)
    expected = models.DecimalField(max_digits=14, decimal_places=2, null=True)
    counted = models.DecimalField(max_digits=14, decimal_places=2, null=True)
    refunds = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    closed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT,
                                  related_name="cash_closings", null=True)
    closed_at = models.DateTimeField(null=True)
    closing_summary = models.JSONField(default=dict, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["branch", "date"], name="one_cash_day_per_branch")]


class OrderSchedule(BranchRecord):
    enabled = models.BooleanField(default=False)
    last_run = models.DateField(null=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["branch"], name="one_order_schedule_per_branch")]


class ReportSchedule(BranchRecord):
    daily = models.BooleanField(default=False)
    monthly = models.BooleanField(default=False)
    last_daily = models.DateField(null=True)
    last_monthly = models.DateField(null=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["branch"], name="one_branch_report_schedule")]


class LostSale(BranchRecord):
    product = models.CharField(max_length=160)
    quantity = models.PositiveIntegerField()
    unit = models.CharField(max_length=8, choices=[("pack", "Pack"), ("piece", "Piece")])


class MonthlyGoal(BranchRecord):
    month = models.DateField()
    sales = models.DecimalField(max_digits=14, decimal_places=2)
    profit = models.DecimalField(max_digits=14, decimal_places=2)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["branch", "month"], name="branch_month_goal")]
