"""Branch storage. StockBatch remains the source of truth for physical units."""
import uuid

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator, RegexValidator
from django.db import models, transaction
from django.db.models import F, Q, Sum

from .access import accessible_branches

from branches.models import Branch
from inventory.models import StockBatch
from masters.models import Product


class ValidatedModel(models.Model):
    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        self.full_clean()
        return super().save(*args, **kwargs)


class RackSettings(ValidatedModel):
    class Layout(models.TextChoices):
        RACK = "rack", "Rack only"
        SHELF = "shelf", "Rack and shelf"
        BIN = "bin", "Rack, shelf and bin"

    branch = models.OneToOneField("branches.Branch", on_delete=models.CASCADE, related_name="rack_settings")
    enabled = models.BooleanField(default=False)
    default_layout = models.CharField(max_length=8, choices=Layout, default=Layout.SHELF)
    suggest_preferred_location = models.BooleanField(default=True)
    require_location_on_receipt = models.BooleanField(default=False)
    allow_split_allocations = models.BooleanField(default=True)
    show_location_at_pos = models.BooleanField(default=True)
    show_location_in_stock = models.BooleanField(default=True)

    def clean(self):
        if self.branch_id and not self.allow_split_allocations:
            split = (
                BatchAllocation.objects.filter(batch__branch_id=self.branch_id)
                .values("batch_id")
                .annotate(locations=models.Count("pk"))
                .filter(locations__gt=1)
            )
            if split.exists():
                raise ValidationError(
                    "Consolidate split batches before disabling split allocations."
                )


class StorageLocation(ValidatedModel):
    maintenance = models.BooleanField(default=False)
    storage = models.CharField(max_length=12, default="room", choices=[
        ("room", "Room temperature"), ("cold", "Refrigerated"), ("restricted", "Restricted"),
    ])
    quarantine = models.CharField(max_length=10, blank=True, choices=[
        ("damaged", "Damaged"), ("expired", "Expired"), ("recalled", "Recalled"),
    ])
    capacity = models.PositiveIntegerField(null=True, blank=True, validators=[MinValueValidator(1)])
    capacity_unit = models.CharField(max_length=6, choices=[("packs", "Packs"), ("pieces", "Pieces")], default="packs")
    refill_at = models.PositiveIntegerField(null=True, blank=True)

    class Kind(models.TextChoices):
        RACK = "rack", "Rack"
        SHELF = "shelf", "Shelf"
        BIN = "bin", "Bin"

    branch = models.ForeignKey("branches.Branch", on_delete=models.PROTECT, related_name="storage_locations")
    parent = models.ForeignKey("self", null=True, blank=True, on_delete=models.PROTECT, related_name="children")
    kind = models.CharField(max_length=8, choices=Kind)
    code = models.CharField(
        max_length=24,
        validators=[
            RegexValidator(
                r"^(?:[A-Z0-9_]+|R-[1-9][0-9]*)$",
                "Use letters, digits or underscores, or a rack number such as R-1.",
            )
        ],
    )
    name = models.CharField(max_length=100, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["branch", "code"],
                condition=Q(parent__isnull=True),
                name="racks_unique_branch_rack",
            ),
            models.UniqueConstraint(
                fields=["parent", "code"], name="racks_unique_child"
            ),
            models.CheckConstraint(
                condition=Q(kind="rack", parent__isnull=True)
                | Q(kind__in=["shelf", "bin"], parent__isnull=False),
                name="racks_valid_level",
            ),
        ]

    @classmethod
    def next_rack_code(cls, branch_id):
        codes = cls.objects.filter(branch_id=branch_id, kind=cls.Kind.RACK).values_list("code", flat=True)
        # Count legacy R01 codes and inactive racks without renaming them.
        numbers = (code.removeprefix("R").removeprefix("-") for code in codes)
        highest = max((int(n) for n in numbers if n.isdecimal()), default=0)
        return f"R-{highest + 1}"

    @transaction.atomic
    def save(self, *args, **kwargs):
        if self.pk:
            StorageLocation.objects.select_for_update().filter(pk=self.pk).first()
        if self.parent_id:
            StorageLocation.objects.select_for_update().filter(pk=self.parent_id).first()
        if self._state.adding and self.kind == self.Kind.RACK and not self.code and self.branch_id:
            Branch.objects.select_for_update().get(pk=self.branch_id)
        return super().save(*args, **kwargs)

    def clean_fields(self, exclude=None):
        if self._state.adding and self.kind == self.Kind.RACK and not self.code and self.branch_id:
            self.code = self.next_rack_code(self.branch_id)
        if self.code:
            self.code = self.code.strip().upper()
        super().clean_fields(exclude=exclude)

    @property
    def rack(self):
        if self.kind == self.Kind.RACK:
            return self
        return self.parent if self.kind == self.Kind.SHELF else self.parent.parent

    @property
    def receiving_blocked(self):
        return self.rack.maintenance

    def clean(self):
        if self.maintenance and self.kind != self.Kind.RACK:
            raise ValidationError({"maintenance": "Set maintenance on the parent rack."})
        if self.capacity and self.refill_at is not None and self.refill_at >= self.capacity:
            raise ValidationError("Refill threshold must be below capacity.")
        if self.quarantine and self.refill_at is not None:
            raise ValidationError("Quarantine locations cannot have refill alerts.")
        if self.pk:
            old = StorageLocation.objects.filter(pk=self.pk).first()
            if old and old.quarantine != self.quarantine and self.allocations.exists():
                raise ValidationError("Move stock out before changing quarantine status.")
            if self.quarantine and self.children.exists():
                raise ValidationError("Use a location without children for quarantine.")
            if self.capacity or self.refill_at is not None:
                if self.allocations.exclude(batch__loose_sale_allowed=self.capacity_unit == "pieces").exists():
                    raise ValidationError("Existing stock uses a different unit.")
                if self.capacity and self.allocations.aggregate(n=Sum("quantity", default=0))["n"] > self.capacity:
                    raise ValidationError("Capacity is below the current quantity.")
        if self.kind != self.Kind.RACK and "-" in (self.code or ""):
            raise ValidationError({"code": "Shelf and bin codes cannot contain hyphens."})
        if self.kind == self.Kind.RACK and self.code and not self.code.startswith("R"):
            raise ValidationError({"code": "Rack codes must start with R, for example R-1."})
        if self.pk:
            previous = StorageLocation.objects.filter(pk=self.pk).first()
            if previous and (
                previous.branch_id,
                previous.parent_id,
                previous.kind,
                previous.code,
            ) != (self.branch_id, self.parent_id, self.kind, self.code):
                raise ValidationError(
                    "Create a new location to change its path or branch."
                )
            if not self.is_active and (
                self.children.filter(is_active=True).exists()
                or self.allocations.exists()
                or self.preferences.exists()
            ):
                raise ValidationError(
                    "Remove active children, preferences and stock first."
                )
        if self.parent_id:
            parent = StorageLocation.objects.filter(pk=self.parent_id).first()
            expected = {self.Kind.SHELF: self.Kind.RACK, self.Kind.BIN: self.Kind.SHELF}
            if parent and parent.quarantine:
                raise ValidationError("Quarantine locations cannot contain child locations.")
            if not parent or parent.kind != expected.get(self.kind):
                raise ValidationError(
                    {"parent": "A shelf needs a rack and a bin needs a shelf."}
                )
            if parent.branch_id != self.branch_id or (
                self.is_active and not parent.is_active
            ):
                raise ValidationError(
                    {"parent": "Choose an active parent in this branch."}
                )
        elif self.kind != self.Kind.RACK:
            raise ValidationError({"parent": "Select a parent location."})

    def __str__(self):
        return f"{self.parent}-{self.code}" if self.parent_id else self.code


def check_location(location_id, branch_id):
    if not StorageLocation.objects.filter(
        pk=location_id, branch_id=branch_id, is_active=True
    ).exists():
        raise ValidationError("Choose a valid storage location in the same branch.")


class ProductLocationPreference(ValidatedModel):
    branch = models.ForeignKey("branches.Branch", on_delete=models.CASCADE)
    product = models.ForeignKey("masters.Product", on_delete=models.CASCADE, related_name="location_preferences")
    location = models.ForeignKey(StorageLocation, on_delete=models.PROTECT, related_name="preferences")

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["branch", "product"], name="racks_one_preference"
            )
        ]

    def clean(self):
        if self.branch_id and self.product_id:
            if not Product.objects.filter(
                pk=self.product_id, retailer__branches__pk=self.branch_id
            ).exists():
                raise ValidationError(
                    {"product": "Product belongs to a different retailer."}
                )
        if self.location_id:
            check_location(self.location_id, self.branch_id)


class BatchAllocation(ValidatedModel):
    held_available = models.PositiveIntegerField(default=0, editable=False)

    batch = models.ForeignKey(StockBatch, on_delete=models.PROTECT, related_name="allocations")
    location = models.ForeignKey(StorageLocation, on_delete=models.PROTECT, related_name="allocations")
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["batch", "location"], name="racks_one_allocation"
            ),
            models.CheckConstraint(
                condition=Q(quantity__gt=0), name="racks_positive_quantity"
            ),
        ]

    @staticmethod
    def unassigned(batch):
        return (
            batch.quantity
            - batch.allocations.aggregate(total=Sum("quantity", default=0))["total"]
        )

    def clean(self):
        if (
            not self.batch_id
            or not self.location_id
            or not isinstance(self.quantity, int)
        ):
            return
        batch = StockBatch.objects.filter(pk=self.batch_id).first()
        if not batch:
            return
        check_location(self.location_id, batch.branch_id)
        loc = StorageLocation.objects.get(pk=self.location_id)
        if loc.capacity or loc.refill_at is not None:
            if batch.loose_sale_allowed != (loc.capacity_unit == "pieces"):
                raise ValidationError(f"{loc} accepts {loc.capacity_unit} only.")
            used = loc.allocations.exclude(pk=self.pk).aggregate(n=Sum("quantity", default=0))["n"]
            if loc.capacity and used + self.quantity > loc.capacity:
                raise ValidationError(f"{loc} capacity exceeded. Refresh and choose another location.")
        others = batch.allocations.exclude(pk=self.pk)
        allocated = others.aggregate(total=Sum("quantity", default=0))["total"]
        if allocated + self.quantity > batch.quantity:
            raise ValidationError(
                {"quantity": "Allocation exceeds physical batch stock."}
            )
        if (
            allocated
            and RackSettings.objects.filter(
                branch_id=batch.branch_id, allow_split_allocations=False
            ).exists()
        ):
            raise ValidationError("This branch does not allow split allocations.")

    @transaction.atomic
    def save(self, *args, **kwargs):
        batch = StockBatch.objects.select_for_update().get(pk=self.batch_id)
        # Serialize new placements with changes to the parent rack's maintenance flag.
        path = StorageLocation.objects.select_related("parent__parent").get(pk=self.location_id)
        rack = StorageLocation.objects.select_for_update().get(pk=path.rack.pk)
        loc = rack if path.pk == rack.pk else StorageLocation.objects.select_for_update().get(pk=path.pk)
        before = BatchAllocation.objects.select_related("location").filter(pk=self.pk).first() if self.pk else None
        if rack.maintenance and (not before or before.location_id != loc.pk or self.quantity > before.quantity):
            raise ValidationError(f"{rack.code} is under maintenance. Choose another rack.")
        if loc.quarantine or (before and before.location.quarantine):
            self._sync_hold(batch, before, self.quantity if loc.quarantine else 0, loc.quarantine)
            if kwargs.get("update_fields"):
                kwargs["update_fields"] = set(kwargs["update_fields"]) | {"held_available"}
        return super().save(*args, **kwargs)

    def _sync_hold(self, batch, before, quantity, reason):
        # Already unavailable damage must not become sellable when a hold is released.
        prior = before.quantity if before and before.location.quarantine else 0
        held = before.held_available if before else 0
        delta = quantity - prior
        if delta > 0 and reason == "damaged":
            existing = batch.allocations.exclude(location__quarantine="").aggregate(
                n=Sum("quantity", default=0))["n"]
            unavailable = batch.quantity - batch.available_qty - batch.reserved_qty
            delta = max(0, delta - max(0, unavailable - existing))
        delta = max(-held, delta)
        if delta > batch.available_qty:
            raise ValidationError("Insufficient unreserved stock for quarantine.")
        self.held_available = held + delta
        if delta:
            batch.available_qty -= delta
            batch.save(update_fields=["available_qty", "updated_at"])

    @transaction.atomic
    def delete(self, *args, **kwargs):
        batch = StockBatch.objects.select_for_update().get(pk=self.batch_id)
        current = BatchAllocation.objects.select_related("location").get(pk=self.pk)
        if current.location.quarantine:
            self._sync_hold(batch, current, 0, "")
        return super().delete(*args, **kwargs)


class RackMovement(ValidatedModel):
    sale_invoice = models.CharField(max_length=50, blank=True, editable=False)

    batch = models.ForeignKey(StockBatch, on_delete=models.PROTECT, related_name="rack_movements")
    source = models.ForeignKey(StorageLocation,on_delete=models.PROTECT,related_name="outgoing",blank=True,null=True,)
    destination = models.ForeignKey(StorageLocation,on_delete=models.PROTECT,related_name="incoming",blank=True,null=True,)
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    created_at = models.DateTimeField(auto_now_add=True)
    remarks = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        constraints = [
            models.CheckConstraint(
                condition=Q(quantity__gt=0), name="racks_positive_movement"
            ),
            models.CheckConstraint(
                condition=(Q(source__isnull=False) | Q(destination__isnull=False))
                & ~Q(source=F("destination")),
                name="racks_distinct_endpoints",
            ),
        ]

    def clean(self):
        if self.source_id == self.destination_id:
            raise ValidationError("Choose different source and destination locations.")
        batch = StockBatch.objects.filter(pk=self.batch_id).first()
        if not batch:
            return
        for location_id in (self.source_id, self.destination_id):
            if location_id:
                check_location(location_id, batch.branch_id)
        if self.created_by_id:
            actor = get_user_model().objects.filter(pk=self.created_by_id).first()
            if not accessible_branches(actor).filter(pk=batch.branch_id).exists():
                raise ValidationError({"created_by": "User is outside this branch."})


class ReturnPlacement(models.Model):
    """A portion of a return traced to a sale pick, including unplaced returns."""
    sales_return = models.ForeignKey("inventory.SalesReturn", on_delete=models.CASCADE, related_name="rack_placements")
    original_code = models.CharField(max_length=74, blank=True)
    destination_code = models.CharField(max_length=74, blank=True)
    quantity = models.PositiveIntegerField()
    restocked = models.BooleanField()
    movement = models.OneToOneField(RackMovement, null=True, on_delete=models.PROTECT, related_name="return_placement")

    class Meta:
        ordering = ["pk"]


class StockVerification(models.Model):
    location = models.ForeignKey(StorageLocation, on_delete=models.PROTECT)
    batch = models.ForeignKey(StockBatch, on_delete=models.PROTECT)
    expected = models.PositiveIntegerField()
    counted = models.PositiveIntegerField()
    checked_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    checked_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-pk"]


class PhoneScanner(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE)
    expires = models.DateTimeField(db_index=True)
    paired = models.BooleanField(default=False)
    waiting = models.BooleanField(default=True)
    location = models.ForeignKey(StorageLocation, null=True, on_delete=models.SET_NULL)
