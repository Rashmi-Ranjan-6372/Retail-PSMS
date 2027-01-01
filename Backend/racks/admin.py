from django import forms
from django.contrib import admin

from branches.models import Branch
from inventory.models import StockBatch
from masters.models import Product

from .access import accessible_branches
from .services import check_enabled, delete_allocation, save_allocation
from .models import (
    BatchAllocation,
    ProductLocationPreference,
    RackMovement,
    RackSettings,
    StorageLocation,
)


class BranchFilter(admin.SimpleListFilter):
    title = "branch"
    parameter_name = "rack_branch"

    def lookups(self, request, model_admin):
        self.branch_field = model_admin.branch_field
        return [
            (str(branch.pk), str(branch))
            for branch in accessible_branches(request.user)
        ]

    def queryset(self, request, queryset):
        if self.value() is None:
            return queryset
        if self.value() not in dict(self.lookup_choices):
            return queryset.none()
        return queryset.filter(**{self.branch_field: self.value()})


class RackAdmin(admin.ModelAdmin):
    branch_field = "branch"
    list_per_page = 10
    list_filter = (BranchFilter,)

    def get_queryset(self, request):
        return (
            super()
            .get_queryset(request)
            .filter(**{self.branch_field + "__in": accessible_branches(request.user)})
        )

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        branches = accessible_branches(request.user)
        related = db_field.related_model
        if related is Branch:
            kwargs["queryset"] = branches
        elif related is Product:
            kwargs["queryset"] = Product.objects.filter(
                retailer_id__in=branches.values("retailer_id")
            )
        elif related is StorageLocation:
            locations = StorageLocation.objects.filter(
                branch__in=branches, is_active=True
            ).select_related("branch", "parent__parent")
            if db_field.name == "parent":
                locations = locations.exclude(kind=StorageLocation.Kind.BIN)
            kwargs["queryset"] = locations
        elif related is StockBatch:
            kwargs["queryset"] = StockBatch.objects.filter(
                branch__in=branches
            ).select_related("product", "branch")
        field = super().formfield_for_foreignkey(db_field, request, **kwargs)
        if field and related in (StorageLocation, StockBatch):
            field.label_from_instance = lambda obj: f"{obj.branch} · {obj}"
        return field


@admin.register(RackSettings)
class RackSettingsAdmin(RackAdmin):
    list_display = (
        "branch",
        "enabled",
        "default_layout",
        "require_location_on_receipt",
        "allow_split_allocations",
    )
    list_select_related = ("branch",)
    list_filter = (BranchFilter, "enabled", "default_layout")
    search_fields = ("branch__name", "branch__code")

    def get_readonly_fields(self, request, obj=None):
        return ("branch",) if obj else ()


class LocationForm(forms.ModelForm):
    code = forms.CharField(
        max_length=24, required=False,
        help_text="Leave blank to assign the next rack code (R-1, R-2…). Enter S02 or B03 for a shelf or bin.",
    )

    class Meta:
        model = StorageLocation
        fields = "__all__"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.is_bound:
            self.data = self.data.copy()
            for field in ("storage", "capacity_unit"):
                self.data.setdefault(self.add_prefix(field), getattr(self.instance, field))

    def clean_code(self):
        code = self.cleaned_data["code"].upper()
        if not code and self.cleaned_data.get("kind") != StorageLocation.Kind.RACK:
            raise forms.ValidationError("Enter a shelf or bin code.")
        return code


@admin.register(StorageLocation)
class StorageLocationAdmin(RackAdmin):
    form = LocationForm
    list_display = ("path", "branch", "kind", "name", "is_active")
    list_select_related = ("branch", "parent__parent")
    list_filter = (BranchFilter, "kind", "is_active")
    search_fields = (
        "code",
        "name",
        "parent__code",
        "parent__parent__code",
        "branch__name",
    )
    ordering = ("branch__name", "code")

    @admin.display(description="Location")
    def path(self, obj):
        return str(obj)

    def get_readonly_fields(self, request, obj=None):
        return ("branch", "kind", "parent", "code") if obj else ()


@admin.register(ProductLocationPreference)
class ProductLocationPreferenceAdmin(RackAdmin):
    list_display = ("product", "branch", "location")
    list_select_related = ("product", "branch", "location__parent__parent")
    search_fields = (
        "product__name",
        "product__strength",
        "branch__name",
        "location__code",
        "location__parent__code",
        "location__parent__parent__code",
    )


class BatchAdmin(RackAdmin):
    branch_field = "batch__branch"

    @admin.display(ordering="batch__branch__name")
    def branch(self, obj):
        return obj.batch.branch


class AllocationForm(forms.ModelForm):
    class Meta:
        model = BatchAllocation
        fields = "__all__"

    def clean(self):
        data = super().clean()
        batch = self.instance.batch if self.instance.pk else data.get("batch")
        if batch:
            check_enabled(batch.branch_id)
        return data


@admin.register(BatchAllocation)
class BatchAllocationAdmin(BatchAdmin):
    form = AllocationForm
    actions = None  # Bulk deletion bypasses delete_model.

    def save_model(self, request, obj, form, change):
        save_allocation(obj, user=request.user)

    def delete_model(self, request, obj):
        delete_allocation(obj, user=request.user)

    def has_delete_permission(self, request, obj=None):
        return super().has_delete_permission(request, obj) and (
            obj is None or RackSettings.objects.filter(branch_id=obj.batch.branch_id, enabled=True).exists()
        )

    list_display = ("batch", "branch", "location", "quantity", "updated_at")
    list_select_related = (
        "batch__product",
        "batch__branch",
        "location__parent__parent",
    )
    search_fields = (
        "batch__batch_no",
        "batch__product__name",
        "location__code",
        "location__parent__code",
        "location__parent__parent__code",
    )
    ordering = ("-updated_at",)

    def get_readonly_fields(self, request, obj=None):
        return ("batch", "updated_at") if obj else ("updated_at",)


@admin.register(RackMovement)
class RackMovementAdmin(BatchAdmin):
    list_display = (
        "created_at",
        "batch",
        "branch",
        "source",
        "destination",
        "quantity",
        "created_by",
    )
    list_select_related = (
        "batch__product",
        "batch__branch",
        "source__parent__parent",
        "destination__parent__parent",
        "created_by",
    )
    search_fields = (
        "batch__batch_no",
        "batch__product__name",
        "source__code",
        "destination__code",
        "created_by__username",
        "remarks",
    )
    date_hierarchy = "created_at"
    empty_value_display = "Unassigned"

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
