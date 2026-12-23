from django.db import models
from django.core.validators import MinValueValidator
from accounts.models import Retailer
from branches.models import Branch

class Customer(models.Model):
    credit_limit = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(0)])
    retailer = models.ForeignKey(Retailer, on_delete=models.CASCADE, related_name="customers")
    branch = models.ForeignKey(Branch, on_delete=models.SET_NULL, null=True, blank=True, related_name="customers")
    name = models.CharField(max_length=150)
    mobile = models.CharField(max_length=15)
    email = models.EmailField(null=True, blank=True)
    address = models.TextField(null=True, blank=True)

    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "customers"

        ordering = ["-id"]

        unique_together = [
            ("retailer", "mobile")
        ]

    def __str__(self):
        return f"{self.name} ({self.mobile})"

class RetailerCustomer(models.Model):

    retailer = models.ForeignKey(Retailer,on_delete=models.CASCADE,related_name="retailer_customers")
    customer = models.ForeignKey(Customer,on_delete=models.CASCADE,related_name="retailer_links")
    branch = models.ForeignKey(Branch,on_delete=models.SET_NULL,null=True,blank=True,related_name="retailer_customers")
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "retailer_customers"
        ordering = ["-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["retailer", "customer"],
                name="unique_customer_per_retailer"
            )
        ]

    def __str__(self):
        return f"{self.customer.name} - {self.retailer}"