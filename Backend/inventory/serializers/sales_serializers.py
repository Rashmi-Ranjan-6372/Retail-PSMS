from inventory.models.constants import PAYMENT_METHOD

from rest_framework import serializers

from inventory.models.sales_models import Sales
from inventory.serializers.sales_item_serializers import (
    SalesItemSerializer
)


class SalesSerializer(serializers.ModelSerializer):

    items = SalesItemSerializer(
        many=True,
        read_only=True
    )

    retailer_name = serializers.CharField(source="retailer.name", read_only=True)
    branch_name = serializers.CharField(source="branch.name", read_only=True, allow_null=True)
    customer_name = serializers.CharField(source="customer.name", read_only=True, allow_null=True)
    outstanding = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    balance_status = serializers.CharField(read_only=True)

    class Meta:
        model = Sales
        fields = "__all__"

        read_only_fields = [
            "retailer",
            "invoice_no",
            "total_amount",
            "net_amount",
            "due_amount",
            "payment_status",
            "created_by",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):

        request = self.context.get("request")
        instance = self.instance

        retailer = (
            attrs.get("retailer")
            or getattr(instance, "retailer", None)
        )

        branch = attrs.get(
            "branch",
            getattr(instance, "branch", None)
        )

        customer = attrs.get(
            "customer",
            getattr(instance, "customer", None)
        )

        discount = attrs.get(
            "discount",
            getattr(instance, "discount", 0)
        )

        paid_amount = attrs.get(
            "paid_amount",
            getattr(instance, "paid_amount", 0)
        )

        if request and request.user.is_authenticated:

            user_retailer = getattr(
                request.user,
                "retailer",
                None
            )

            if user_retailer:
                retailer = user_retailer

            elif not request.user.is_superuser:
                raise serializers.ValidationError({
                    "retailer": "Retailer account is required."
                })

        if not retailer:
            raise serializers.ValidationError({
                "retailer": "Retailer is required."
            })

        if branch and branch.retailer_id != retailer.id:
            raise serializers.ValidationError({
                "branch": "Branch does not belong to this retailer."
            })

        if customer and customer.retailer_id != retailer.id:
            raise serializers.ValidationError({
                "customer": "Customer does not belong to this retailer."
            })

        if discount < 0:
            raise serializers.ValidationError({
                "discount": "Discount cannot be negative."
            })

        if paid_amount < 0:
            raise serializers.ValidationError({
                "paid_amount": "Paid amount cannot be negative."
            })

        attrs["retailer"] = retailer

        return attrs

    def create(self, validated_data):

        request = self.context.get("request")

        if request and request.user.is_authenticated:
            validated_data["created_by"] = request.user

        return super().create(validated_data)

class PickPreview(serializers.Serializer):
    code = serializers.CharField(allow_null=True, max_length=74)
    qty = serializers.IntegerField(min_value=1)


class BatchPreview(serializers.Serializer):
    picks = PickPreview(many=True, required=False)
    batch = serializers.IntegerField(min_value=1)
    qty = serializers.IntegerField(min_value=1)
    sale_price = serializers.DecimalField(max_digits=10, decimal_places=2)


class CheckoutLine(serializers.Serializer):
    loose_sale_allowed = serializers.BooleanField(default=False)
    batch = serializers.IntegerField(min_value=1, required=False)
    product = serializers.IntegerField(min_value=1, required=False)
    expected = BatchPreview(many=True, required=False, allow_empty=False)
    qty = serializers.IntegerField(min_value=1)
    free_qty = serializers.IntegerField(min_value=0, default=0)
    discount = serializers.DecimalField(max_digits=10, decimal_places=2, default=0)
    tax_percent = serializers.DecimalField(max_digits=5, decimal_places=2, default=0)


    def validate(self, attrs):
        if ("batch" in attrs) == ("product" in attrs):
            raise serializers.ValidationError("Specify either a product or an existing batch.")
        if "product" in attrs and any(attrs[key] for key in ("free_qty", "discount", "tax_percent")):
            raise serializers.ValidationError("Use the invoice discount for product-based checkout.")
        return attrs


class DuePreview(serializers.Serializer):
    invoice_no = serializers.CharField(max_length=50)
    outstanding = serializers.DecimalField(max_digits=12, decimal_places=2)


class CheckoutInput(serializers.Serializer):
    checkout_id = serializers.UUIDField(required=False)
    counter = serializers.CharField(max_length=30, default="Main")
    customer_mobile = serializers.RegexField(r"^[0-9]{10}$", required=False)
    customer_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    include_dues = DuePreview(many=True, required=False, allow_empty=False)
    customer = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    items = CheckoutLine(many=True, allow_empty=False)
    discount = serializers.DecimalField(max_digits=10, decimal_places=2, default=0)
    paid_amount = serializers.DecimalField(max_digits=12, decimal_places=2, default=0)
    payment_method = serializers.ChoiceField(choices=PAYMENT_METHOD, default="CASH")
    remarks = serializers.CharField(required=False, allow_blank=True)
