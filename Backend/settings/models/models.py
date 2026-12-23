
from django.db import models, transaction
from django.conf import settings
from django.core.exceptions import ValidationError

from accounts.models import Retailer
from branches.models import Branch


class GeneralSetting(models.Model):

    retailer = models.OneToOneField(Retailer,on_delete=models.CASCADE,related_name="general_setting")
    currency = models.CharField(max_length=10,default="INR")
    timezone = models.CharField(max_length=100,default="Asia/Kolkata")
    low_stock_limit = models.PositiveIntegerField(default=10)
    enable_gst = models.BooleanField(default=True)
    enable_barcode = models.BooleanField(default=True)
    enable_expiry_alert = models.BooleanField(default=True)
    enable_loose_sale = models.BooleanField(default=True)
    enable_negative_stock = models.BooleanField(default=False)

    created_by = models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.SET_NULL,null=True,blank=True,related_name="created_general_settings")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return f"{self.retailer.name} Settings"


class FinancialYear(models.Model):

    retailer = models.ForeignKey(Retailer,on_delete=models.CASCADE,related_name="financial_years")
    branch = models.ForeignKey(Branch,on_delete=models.SET_NULL,null=True,blank=True,related_name="financial_years")
    name = models.CharField(max_length=50)
    start_date = models.DateField()
    end_date = models.DateField()
    is_active = models.BooleanField(default=False)
    closing_balances = models.JSONField(default=dict, blank=True, editable=False)
    closed_at = models.DateTimeField(null=True, blank=True, editable=False)
    closed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                  null=True, blank=True, editable=False, related_name="closed_financial_years")
    remarks = models.TextField(null=True,blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.SET_NULL,null=True,blank=True,related_name="created_financial_years")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:

        ordering = ["-id"]

        indexes = [
            models.Index(
                fields=["retailer", "branch"],
                name="fy_retailer_branch_idx"
            ),
            models.Index(
                fields=["retailer", "is_active"],
                name="fy_retailer_active_idx"
            ),
            models.Index(
                fields=["start_date", "end_date"],
                name="fy_date_range_idx"
            ),
        ]

        constraints = [

            # One financial year name per retailer-wide scope.
            models.UniqueConstraint(
                fields=["retailer", "name"],
                condition=models.Q(branch__isnull=True),
                name="unique_retailer_financial_year"
            ),

            # One financial year name per branch.
            models.UniqueConstraint(
                fields=["retailer", "branch", "name"],
                condition=models.Q(branch__isnull=False),
                name="unique_branch_financial_year"
            ),

            # Only one active retailer-wide financial year.
            models.UniqueConstraint(
                fields=["retailer"],
                condition=models.Q(
                    branch__isnull=True,
                    is_active=True
                ),
                name="unique_active_retailer_financial_year"
            ),

            # Only one active financial year per branch.
            models.UniqueConstraint(
                fields=["retailer", "branch"],
                condition=models.Q(
                    branch__isnull=False,
                    is_active=True
                ),
                name="unique_active_branch_financial_year"
            ),
        ]

    def clean(self):

        if self.start_date and self.end_date:
            if self.start_date >= self.end_date:
                raise ValidationError({
                    "end_date": "End date must be greater than start date."
                })

        if self.branch_id and self.retailer_id:
            if self.branch.retailer_id != self.retailer_id:
                raise ValidationError({
                    "branch": "Selected branch does not belong to this retailer."
                })

        if self.retailer_id and self.start_date and self.end_date:
            current_dates = (self.retailer_id, self.branch_id, self.start_date, self.end_date)
            saved_dates = (
                FinancialYear.objects.filter(pk=self.pk)
                .values_list("retailer_id", "branch_id", "start_date", "end_date")
                .first()
            ) if self.pk else None

            if current_dates != saved_dates and FinancialYear.objects.filter(
                retailer_id=self.retailer_id,
                branch_id=self.branch_id,
                start_date__lte=self.end_date,
                end_date__gte=self.start_date,
            ).exclude(pk=self.pk).exists():
                raise ValidationError({"start_date": "These dates overlap another financial year in this scope."})

    def save(self, *args, **kwargs):
        with transaction.atomic():
            if self.retailer_id:
                Retailer.objects.select_for_update().get(pk=self.retailer_id)

            if self.pk and FinancialYear.objects.filter(pk=self.pk, closed_at__isnull=False).exists():
                raise ValidationError("Closed financial years cannot be changed.")

            update_fields = kwargs.get("update_fields")
            if self.is_active and (update_fields is None or "is_active" in update_fields):

                queryset = FinancialYear.objects.filter(
                    retailer_id=self.retailer_id,
                    branch_id=self.branch_id,
                    is_active=True
                )

                if self.pk:
                    queryset = queryset.exclude(pk=self.pk)

                queryset.update(is_active=False)

            self.full_clean()
            super().save(*args, **kwargs)

    def __str__(self):
        scope = self.branch.name if self.branch_id else "All Branches"
        return f"{self.name} | {scope}"


class SettingsSnapshot(models.Model):
    retailer = models.ForeignKey(Retailer, on_delete=models.CASCADE)
    values = models.JSONField()
    source = models.CharField(max_length=32)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]


class SettingsSchedule(models.Model):
    retailer = models.OneToOneField(Retailer, on_delete=models.CASCADE)
    frequency = models.CharField(max_length=10, default="off")
    next_run = models.DateTimeField(null=True, blank=True)
