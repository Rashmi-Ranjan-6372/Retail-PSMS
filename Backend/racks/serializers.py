"""Rack API representations. Views must also scope their read querysets."""

from copy import copy

from django.core.exceptions import (
    NON_FIELD_ERRORS,
    ValidationError as ModelValidationError,
)
from rest_framework import serializers
from rest_framework.settings import api_settings

from inventory.models import StockBatch
from masters.models import Product

from .access import accessible_branches
from .services import check_enabled, save_allocation
from .models import (
    BatchAllocation,
    ProductLocationPreference,
    RackMovement,
    RackSettings,
    StorageLocation,
    StockVerification,
)


def validation_error(error):
    errors = (
        error.message_dict
        if hasattr(error, "message_dict")
        else {NON_FIELD_ERRORS: error.messages}
    )
    if NON_FIELD_ERRORS in errors:
        errors[api_settings.NON_FIELD_ERRORS_KEY] = errors.pop(NON_FIELD_ERRORS)
    return serializers.ValidationError(errors)


class RackSerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    fixed_fields = ("branch",)

    class Meta:
        validators = []

    def branches(self):
        user = getattr(self.context.get("request"), "user", None)
        return accessible_branches(user).filter(is_active=True, deleted_at__isnull=True)

    def get_fields(self):
        fields = super().get_fields()
        branches = self.branches()
        if "branch" in fields and not fields["branch"].read_only:
            fields["branch"].queryset = branches
        if "product" in fields and not fields["product"].read_only:
            fields["product"].queryset = Product.objects.filter(
                retailer_id__in=branches.values("retailer_id"),
                is_active=True,
                deleted_at__isnull=True,
            )
        if "batch" in fields:
            fields["batch"].queryset = StockBatch.objects.filter(branch__in=branches)
        for key in ("parent", "location"):
            if key in fields:
                fields[key].queryset = StorageLocation.objects.filter(
                    branch__in=branches, is_active=True
                ).select_related("parent__parent")
        return fields

    def validate(self, attrs):
        if self.instance is not None:
            owner = (
                self.instance.batch
                if isinstance(self.instance, BatchAllocation)
                else self.instance
            )
            if not self.branches().filter(pk=owner.branch_id).exists():
                raise serializers.ValidationError(
                    "This record is outside your branch access."
                )
            for field in self.fixed_fields:
                if field in attrs and attrs[field] != getattr(self.instance, field):
                    raise serializers.ValidationError(
                        {field: "This field cannot be changed."}
                    )

        candidate = (
            copy(self.instance) if self.instance is not None else self.Meta.model()
        )
        for field, value in attrs.items():
            setattr(candidate, field, value)
        try:
            candidate.full_clean()
        except ModelValidationError as exc:
            raise validation_error(exc) from exc
        return attrs

    def save(self, **kwargs):
        try:
            return super().save(**kwargs)
        except ModelValidationError as exc:
            raise validation_error(exc) from exc


class RackSettingsSerializer(RackSerializer):
    class Meta(RackSerializer.Meta):
        model = RackSettings
        fields = (
            "id",
            "branch",
            "branch_name",
            "enabled",
            "default_layout",
            "suggest_preferred_location",
            "require_location_on_receipt",
            "allow_split_allocations",
            "show_location_at_pos",
            "show_location_in_stock",
        )


class StorageLocationSerializer(RackSerializer):
    code = serializers.CharField(max_length=24, required=False, allow_blank=True)
    receiving_blocked = serializers.BooleanField(read_only=True)
    full_code = serializers.CharField(source="__str__", read_only=True)
    kind_label = serializers.CharField(source="get_kind_display", read_only=True)

    class Meta(RackSerializer.Meta):
        model = StorageLocation
        fields = (
            "id",
            "branch",
            "branch_name",
            "parent",
            "kind",
            "kind_label",
            "code",
            "maintenance",
            "receiving_blocked",
            "full_code",
            "storage",
            "quarantine",
            "capacity",
            "capacity_unit",
            "refill_at",
            "name",
            "is_active",
        )

    def validate_code(self, value):
        return value.upper()


class ProductLocationPreferenceSerializer(RackSerializer):
    product_name = serializers.StringRelatedField(source="product")
    location_code = serializers.StringRelatedField(source="location")
    fixed_fields = ("branch", "product")

    class Meta(RackSerializer.Meta):
        model = ProductLocationPreference
        fields = (
            "id",
            "branch",
            "branch_name",
            "product",
            "product_name",
            "location",
            "location_code",
        )


class BatchAllocationSerializer(RackSerializer):
    product = serializers.IntegerField(source="batch.product_id", read_only=True)
    branch = serializers.IntegerField(source="batch.branch_id", read_only=True)
    branch_name = serializers.CharField(source="batch.branch.name", read_only=True)
    batch_no = serializers.CharField(source="batch.batch_no", read_only=True)
    product_name = serializers.StringRelatedField(source="batch.product")
    location_code = serializers.StringRelatedField(source="location")
    fixed_fields = ("batch",)

    class Meta(RackSerializer.Meta):
        model = BatchAllocation
        fields = (
            "id",
            "branch",
            "branch_name",
            "batch",
            "product",
            "batch_no",
            "product_name",
            "location",
            "location_code",
            "quantity",
            "updated_at",
        )
        read_only_fields = ("updated_at",)

    def validate(self, attrs):
        attrs = super().validate(attrs)
        batch = self.instance.batch if self.instance else attrs["batch"]
        try:
            check_enabled(batch.branch_id)
        except ModelValidationError as exc:
            raise validation_error(exc) from exc
        return attrs

    def create(self, validated_data):
        return save_allocation(
            BatchAllocation(**validated_data), user=self.context["request"].user
        )

    def update(self, instance, validated_data):
        allocation = copy(instance)
        for field, value in validated_data.items():
            setattr(allocation, field, value)
        return save_allocation(allocation, user=self.context["request"].user)


class RackMovementSerializer(serializers.ModelSerializer):

    branch = serializers.IntegerField(source="batch.branch_id", read_only=True)
    branch_name = serializers.CharField(source="batch.branch.name", read_only=True)
    batch_no = serializers.CharField(source="batch.batch_no", read_only=True)
    product_name = serializers.StringRelatedField(source="batch.product")
    source_code = serializers.StringRelatedField(source="source")
    return_origin = serializers.CharField(
        source="return_placement.original_code", default=None, read_only=True
    )
    destination_code = serializers.StringRelatedField(source="destination")
    created_by_name = serializers.CharField(
        source="created_by.username", read_only=True
    )

    class Meta:
        model = RackMovement
        fields = (
            "id",
            "branch",
            "branch_name",
            "batch",
            "batch_no",
            "product_name",
            "source",
            "source_code",
            "destination",
            "destination_code",
            "sale_invoice",
            "return_origin",
            "quantity",
            "created_by",
            "created_by_name",
            "created_at",
            "remarks",
        )
        read_only_fields = fields

    def to_internal_value(self, data):
        raise serializers.ValidationError("Rack movement history is read-only.")


class StockMoveSerializer(serializers.Serializer):
    """A null endpoint represents unassigned physical stock."""

    batch = serializers.PrimaryKeyRelatedField(queryset=StockBatch.objects.none())
    source = serializers.PrimaryKeyRelatedField(
        queryset=StorageLocation.objects.none(), allow_null=True
    )
    destination = serializers.PrimaryKeyRelatedField(
        queryset=StorageLocation.objects.none(), allow_null=True
    )
    quantity = serializers.IntegerField(min_value=1, max_value=2147483647)
    remarks = serializers.CharField(max_length=255, allow_blank=True, required=False)

    def get_fields(self):
        fields = super().get_fields()
        user = getattr(self.context.get("request"), "user", None)
        branches = accessible_branches(user).filter(
            is_active=True, deleted_at__isnull=True
        )
        fields["batch"].queryset = StockBatch.objects.filter(branch__in=branches)
        locations = StorageLocation.objects.filter(branch__in=branches, is_active=True)
        fields["source"].queryset = locations
        fields["destination"].queryset = locations
        return fields

    def validate(self, attrs):
        if attrs["source"] == attrs["destination"]:
            raise serializers.ValidationError(
                "Choose different source and destination locations."
            )
        for key in ("source", "destination"):
            location = attrs[key]
            if location and location.branch_id != attrs["batch"].branch_id:
                raise serializers.ValidationError(
                    {key: "Choose a location in the batch branch."}
                )
        return attrs


class StockCheckSerializer(serializers.ModelSerializer):
    location_code = serializers.StringRelatedField(source="location", read_only=True)
    product_name = serializers.StringRelatedField(
        source="batch.product", read_only=True
    )
    batch_no = serializers.CharField(source="batch.batch_no", read_only=True)
    operator = serializers.CharField(source="checked_by.username", read_only=True)

    class Meta:
        model = StockVerification
        fields = (
            "id",
            "location",
            "batch",
            "location_code",
            "product_name",
            "batch_no",
            "operator",
            "expected",
            "counted",
            "checked_at",
        )


class BulkInput(serializers.Serializer):
    branch = serializers.IntegerField(min_value=1)
    racks = serializers.IntegerField(min_value=1, max_value=50)
    shelves = serializers.IntegerField(min_value=0, max_value=50)
    bins = serializers.IntegerField(min_value=0, max_value=50)
    storage = serializers.ChoiceField(
        choices=["room", "cold", "restricted"], default="room"
    )
