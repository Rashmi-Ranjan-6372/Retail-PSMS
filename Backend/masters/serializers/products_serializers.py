from django.db import transaction
from rest_framework import serializers

from masters.models.product_variants_models import ProductVariant
from masters.models.products_models import Product
from masters.serializers.product_variants_serializers import ProductVariantSerializer


class PackagingSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False, min_value=1)

    class Meta:
        model = ProductVariant
        fields = [
            "id", "variant_name", "units_per_pack", "sku", "barcode",
            "loose_sale_allowed", "is_active",
        ]

    def validate(self, attrs):
        if not attrs.get("variant_name"):
            raise serializers.ValidationError("Packaging name is required.")
        return attrs


class ProductSerializer(serializers.ModelSerializer):
    reorder_quantity = serializers.IntegerField(min_value=1, max_value=10000000, required=False, allow_null=True)
    minimum_stock = serializers.IntegerField(min_value=0, max_value=10000000, required=False, allow_null=True)
    variants = PackagingSerializer(many=True, required=False)


    preferred_supplier_name = serializers.CharField(source="preferred_supplier.name", read_only=True, allow_null=True)
    category_name = serializers.CharField(source="category.name", read_only=True)

    class Meta:
        model = Product

        fields = [
            "id",
            "retailer",
            "name",
            "category",
            "category_name",
            "variants",
            "minimum_stock",
            "reorder_quantity",
            "preferred_supplier",
            "preferred_supplier_name",
            "strength",
            "prescription_required",
            "is_active",
            "deleted_at",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "retailer",
            "is_active",
            "deleted_at",
            "created_at",
            "updated_at",
        ]

    def validate_name(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError("Product name is required.")

        return value

    def validate_strength(self, value):
        return (value or "").strip()

    def validate(self, attrs):

        request = self.context.get("request")

        if not request:
            raise serializers.ValidationError("Request context is required.")

        user = request.user
        retailer = getattr(user, "retailer", None)

        if not user.is_superuser and not retailer:
            raise serializers.ValidationError("Retailer account is not assigned.")

        category = attrs.get("category", getattr(self.instance, "category", None))
        name = attrs.get("name", getattr(self.instance, "name", None))
        strength = attrs.get("strength", getattr(self.instance, "strength", "")) or ""

        supplier = attrs.get("preferred_supplier")
        if supplier:
            owner = self.instance.retailer_id if self.instance else user.retailer_id
            if user.is_superuser and not self.instance:
                owner = self.context.get("retailer_id", owner)
            if supplier.retailer_id != owner or not supplier.is_active or supplier.deleted_at:
                raise serializers.ValidationError({"preferred_supplier": "Choose an active supplier for this retailer."})
            if user.role == "admin" and not supplier.branches.filter(pk=user.branch_id).exists():
                raise serializers.ValidationError({"preferred_supplier": "Supplier unavailable at this branch."})

        if category:

            if not user.is_superuser and category.retailer_id != retailer.id:
                raise serializers.ValidationError(
                    {"category": "Category does not belong to this retailer."}
                )

            if not category.is_active:
                raise serializers.ValidationError(
                    {"category": "Cannot use an inactive category."}
                )

        if name:

            product_retailer = (
                retailer if retailer else getattr(self.instance, "retailer", None)
            )

            if not product_retailer:
                raise serializers.ValidationError({"retailer": "Retailer is required."})

            queryset = Product.objects.filter(
                retailer=product_retailer,
                name__iexact=name,
                strength__iexact=strength,
            )

            if self.instance:
                queryset = queryset.exclude(id=self.instance.id)

            if queryset.exists():
                raise serializers.ValidationError(
                    {
                        "name": "Product with the same name and strength already exists."
                    }
                )

        return attrs

    def validate_variants(self, rows):
        existing = {}
        if self.instance:
            existing = {pack.pk: pack.variant_name for pack in self.instance.variants.all()}
        ids = set()
        names = set()
        for row in rows:
            pk = row.get("id")
            if pk is not None:
                if pk not in existing or pk in ids:
                    raise serializers.ValidationError("Invalid or repeated packaging ID for this product.")
                ids.add(pk)
            name = row["variant_name"].casefold()
            if name in names or any(
                other != pk and value.casefold() == name for other, value in existing.items()
            ):
                raise serializers.ValidationError("Choose a unique name for each package.")
            names.add(name)
        return rows

    @staticmethod
    def save_packaging(product, rows):
        if not rows:
            return
        existing = {pack.pk: pack for pack in product.variants.select_for_update()}
        for row in rows:
            pk = row.pop("id", None)
            if pk is None:
                product.variants.create(**row)
            elif pk in existing:
                ProductVariantSerializer().update(existing[pk], row)
            else:
                raise serializers.ValidationError({"variants": "Packaging has changed. Reload the product."})

    @transaction.atomic
    def create(self, validated_data):
        request = self.context["request"]
        user = request.user

        if not user.is_superuser and not user.retailer_id:
            raise serializers.ValidationError("Retailer account is not assigned.")

        if not user.is_superuser:
            validated_data["retailer"] = user.retailer

        rows = validated_data.pop("variants", [])
        product = super().create(validated_data)
        self.save_packaging(product, rows)
        return product

    @transaction.atomic
    def update(self, instance, validated_data):

        validated_data.pop("retailer", None)

        rows = validated_data.pop("variants", [])
        product = super().update(instance, validated_data)
        self.save_packaging(product, rows)
        return product
