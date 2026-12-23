from rest_framework import serializers

from inventory.models.expiry_damage_models import ExpiryDamage


class ExpiryDamageSerializer(serializers.ModelSerializer):

    branch_name = serializers.CharField(source="branch.name", read_only=True, allow_null=True)
    product_name = serializers.CharField(source="product", read_only=True, allow_null=True)
    batch_no = serializers.CharField(source="batch.batch_no", read_only=True, allow_null=True)

    supplier_name = serializers.CharField(source="batch.supplier.name", read_only=True, allow_null=True)
    recorded_by = serializers.CharField(source="created_by.username", read_only=True, allow_null=True)

    class Meta:
        model = ExpiryDamage

        fields = "__all__"

        read_only_fields = [
            "retailer",
            "total_loss",
            "created_by",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):

        request = self.context.get("request")

        instance = self.instance

        retailer = attrs.get("retailer") or getattr(instance, "retailer", None)

        branch = (
            attrs.get("branch")
            if "branch" in attrs
            else getattr(instance, "branch", None)
        )

        product = attrs.get("product") or getattr(instance, "product", None)

        batch = attrs.get("batch") or getattr(instance, "batch", None)

        quantity = attrs.get("quantity", getattr(instance, "quantity", None))

        unit_price = attrs.get("unit_price", getattr(instance, "unit_price", None))

        if request and request.user.is_authenticated:

            user_retailer = getattr(request.user, "retailer", None)

            if user_retailer:
                retailer = user_retailer

            elif not request.user.is_superuser:
                raise serializers.ValidationError(
                    {"retailer": "Retailer account is required."}
                )

        if not retailer:
            raise serializers.ValidationError({"retailer": "Retailer is required."})

        if branch and branch.retailer_id != retailer.id:
            raise serializers.ValidationError(
                {"branch": "Branch does not belong to this retailer."}
            )

        if product and product.retailer_id != retailer.id:
            raise serializers.ValidationError(
                {"product": "Product does not belong to this retailer."}
            )

        if batch:

            if batch.retailer_id != retailer.id:
                raise serializers.ValidationError(
                    {"batch": "Batch does not belong to this retailer."}
                )

            if product and batch.product_id != product.id:
                raise serializers.ValidationError(
                    {"batch": "Batch does not belong to this product."}
                )

            if branch and batch.branch_id != branch.id:
                raise serializers.ValidationError(
                    {"batch": "Batch does not belong to this branch."}
                )

        if quantity is not None and quantity <= 0:
            raise serializers.ValidationError(
                {"quantity": "Quantity must be greater than 0."}
            )

        if unit_price is not None and unit_price < 0:
            raise serializers.ValidationError(
                {"unit_price": "Unit price cannot be negative."}
            )

        if batch and quantity is not None:

            if instance is None and quantity > batch.available_qty:
                raise serializers.ValidationError(
                    {"quantity": "Damage/expiry quantity exceeds available stock."}
                )

        attrs["retailer"] = retailer

        return attrs

    def create(self, validated_data):

        request = self.context.get("request")

        if request and request.user.is_authenticated:
            validated_data["created_by"] = request.user

        return super().create(validated_data)
