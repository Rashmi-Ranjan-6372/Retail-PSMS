from django.core.exceptions import ValidationError as ModelValidationError
from django.db import IntegrityError, transaction
from django.db.models import Q, Sum
from django.db.models.deletion import ProtectedError
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated, SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminOrReadOnly, IsAdminOrStaff
from accounts.views import create_audit_log
from config.pagination import paginate
from inventory.access import check_inventory_write

from .access import accessible_branches
from .models import (
    BatchAllocation,
    ProductLocationPreference,
    RackMovement,
    RackSettings,
    StorageLocation,
    StockVerification,
)
from .serializers import (
    BatchAllocationSerializer,
    ProductLocationPreferenceSerializer,
    RackMovementSerializer,
    RackSettingsSerializer,
    StockMoveSerializer,
    StockCheckSerializer,
    BulkInput,
    StorageLocationSerializer,
    validation_error,
)
from .services import delete_allocation, move_stock


class RackAPIView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrStaff, IsAdminOrReadOnly]
    branch_lookup = "branch"
    filters = {}

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method not in SAFE_METHODS and not request.user.is_superuser:
            check_inventory_write(request.user)

    def handle_exception(self, exc):
        if isinstance(exc, ModelValidationError):
            exc = validation_error(exc)
        if isinstance(exc, ProtectedError):
            exc = serializers.ValidationError(
                "This location is still in use. Deactivate it instead."
            )
        elif isinstance(exc, IntegrityError):
            exc = serializers.ValidationError(
                "Conflicting rack data. Refresh and try again."
            )
        response = super().handle_exception(exc)
        if isinstance(exc, serializers.ValidationError):
            response.data = {"success": False, "errors": response.data}
        elif isinstance(response.data, dict) and "detail" in response.data:
            response.data = {"success": False, "message": response.data["detail"]}
        return response

    def get_queryset(self, request):
        branches = accessible_branches(request.user).filter(
            is_active=True, deleted_at__isnull=True
        )
        return self.queryset.filter(**{self.branch_lookup + "__in": branches})

    def get_object(self, request, pk):
        obj = self.get_queryset(request).filter(pk=pk).first()
        if obj is None:
            raise NotFound(f"{self.label} not found.")
        return obj

    def audit(self, request, action, pk):
        create_audit_log(
            user=request.user,
            action=action,
            model_name=self.queryset.model.__name__,
            object_id=pk,
            description=f"{self.label} #{pk}: {action}",
            request=request,
        )

    def write(self, request, instance=None, partial=False):
        serializer = self.serializer_class(
            instance, data=request.data, partial=partial, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        creating = instance is None
        with transaction.atomic():
            obj = serializer.save()
            self.audit(request, "create" if creating else "update", obj.pk)
        action = "created" if creating else "updated"
        return Response(
            {
                "success": True,
                "message": f"{self.label} {action} successfully.",
                "data": serializer.data,
            },
            status=status.HTTP_201_CREATED if creating else status.HTTP_200_OK,
        )


class RackListCreateAPIView(RackAPIView):
    def get(self, request):
        rows = self.get_queryset(request)
        params = request.query_params
        for param, lookup in {"branch": self.branch_lookup, **self.filters}.items():
            if params.get(param):
                field = serializers.IntegerField(min_value=1, max_value=2**63 - 1)
                rows = rows.filter(**{lookup: field.run_validation(params[param])})
        if self.queryset.model is StorageLocation:
            if params.get("kind"):
                kind = serializers.ChoiceField(choices=StorageLocation.Kind.choices)
                rows = rows.filter(kind=kind.run_validation(params["kind"]))
            if params.get("is_active"):
                rows = rows.filter(
                    is_active=serializers.BooleanField().run_validation(
                        params["is_active"]
                    )
                )
        rows, pagination = paginate(request, rows, include_count=True)
        serializer = self.serializer_class(
            rows, many=True, context={"request": request}
        )
        return Response({"success": True, **pagination, "data": serializer.data})

    def post(self, request):
        return self.write(request)


class RackDetailAPIView(RackAPIView):
    def get(self, request, pk):
        obj = self.get_object(request, pk)
        serializer = self.serializer_class(obj, context={"request": request})
        return Response({"success": True, "data": serializer.data})

    def put(self, request, pk):
        return self.write(request, self.get_object(request, pk))

    def patch(self, request, pk):
        return self.write(request, self.get_object(request, pk), partial=True)

    @transaction.atomic
    def delete(self, request, pk):
        obj = self.get_object(request, pk)
        if isinstance(obj, BatchAllocation):
            delete_allocation(obj, user=request.user)
        else:
            obj.delete()
        self.audit(request, "delete", pk)
        return Response(
            {"success": True, "message": f"{self.label} deleted successfully."}
        )


class SettingsResource:
    label = "Rack settings"
    queryset = RackSettings.objects.select_related("branch").order_by("branch_id")
    serializer_class = RackSettingsSerializer


class RackSettingsListCreateAPIView(SettingsResource, RackListCreateAPIView):
    pass


class RackSettingsDetailAPIView(SettingsResource, RackDetailAPIView):
    http_method_names = ["get", "put", "patch", "head", "options"]


class LocationResource:
    label = "Storage location"
    queryset = StorageLocation.objects.select_related(
        "branch", "parent__parent"
    ).order_by("branch_id", "code")
    serializer_class = StorageLocationSerializer
    filters = {"parent": "parent_id"}


class StorageLocationListCreateAPIView(LocationResource, RackListCreateAPIView):
    pass


class StorageLocationDetailAPIView(LocationResource, RackDetailAPIView):
    def delete(self, request, pk):
        # Preserve location paths referenced by existing history.
        obj = self.get_object(request, pk)
        serializer = self.serializer_class(
            obj, data={"is_active": False}, partial=True, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            serializer.save()
            self.audit(request, "deactivate", pk)
        return Response(
            {
                "success": True,
                "message": "Storage location deactivated.",
                "data": serializer.data,
            }
        )


class PreferenceResource:
    label = "Product location preference"
    queryset = ProductLocationPreference.objects.select_related(
        "branch", "product", "location__parent__parent"
    ).order_by("product__name")
    serializer_class = ProductLocationPreferenceSerializer
    filters = {"product": "product_id", "location": "location_id"}


class ProductLocationPreferenceListCreateAPIView(
    PreferenceResource, RackListCreateAPIView
):
    pass


class ProductLocationPreferenceDetailAPIView(PreferenceResource, RackDetailAPIView):
    pass


class AllocationResource:
    label = "Batch allocation"
    branch_lookup = "batch__branch"
    queryset = BatchAllocation.objects.select_related(
        "batch__product", "batch__branch", "location__parent__parent"
    ).order_by("-updated_at")
    serializer_class = BatchAllocationSerializer
    filters = {
        "batch": "batch_id",
        "product": "batch__product_id",
        "location": "location_id",
    }


class BatchAllocationListCreateAPIView(AllocationResource, RackListCreateAPIView):
    pass


class BatchAllocationDetailAPIView(AllocationResource, RackDetailAPIView):
    pass


class MovementResource:
    label = "Rack movement"
    branch_lookup = "batch__branch"
    queryset = RackMovement.objects.select_related(
        "batch__product",
        "batch__branch",
        "source__parent__parent",
        "destination__parent__parent",
        "return_placement",
        "created_by",
    )
    serializer_class = RackMovementSerializer
    filters = {
        "batch": "batch_id",
        "product": "batch__product_id",
        "source": "source_id",
        "destination": "destination_id",
    }


class RackMovementListCreateAPIView(MovementResource, RackListCreateAPIView):
    @transaction.atomic
    def post(self, request):
        command = StockMoveSerializer(data=request.data, context={"request": request})
        command.is_valid(raise_exception=True)
        movement = move_stock(user=request.user, **command.validated_data)
        self.audit(request, "create", movement.pk)
        return Response(
            {
                "success": True,
                "message": "Stock moved successfully.",
                "data": RackMovementSerializer(movement).data,
            },
            status=status.HTTP_201_CREATED,
        )


class RackMovementDetailAPIView(MovementResource, RackDetailAPIView):
    http_method_names = ["get", "head", "options"]


class BulkLocations(LocationResource, RackAPIView):
    @transaction.atomic
    def post(self, request):
        form = BulkInput(data=request.data)
        form.is_valid(raise_exception=True)
        values = form.validated_data
        branch = (
            accessible_branches(request.user)
            .select_for_update()
            .filter(is_active=True, deleted_at__isnull=True, pk=values["branch"])
            .first()
        )
        if not branch:
            raise NotFound("Branch unavailable.")
        racks, shelves, bins = (values[key] for key in ("racks", "shelves", "bins"))
        count = racks * (1 + shelves * (1 + bins))
        if count > 250 or (bins and not shelves):
            raise serializers.ValidationError(
                "Create at most 250 locations and include shelves for bins."
            )

        def create(kind, parent=None, code=""):
            return StorageLocation.objects.create(
                branch=branch,
                kind=kind,
                parent=parent,
                code=code,
                storage=values["storage"],
            )

        for _ in range(racks):
            rack = create("rack")
            for i in range(shelves):
                shelf = create("shelf", rack, f"S{i+1:02}")
                for j in range(bins):
                    create("bin", shelf, f"B{j+1:02}")
            self.audit(request, "create", rack.pk)
        return Response({"success": True, "count": count}, status=201)


class StockChecks(RackListCreateAPIView):
    label = "Stock verification"
    queryset = StockVerification.objects.select_related(
        "checked_by", "location__parent__parent", "batch__product"
    )
    serializer_class = StockCheckSerializer
    branch_lookup = "location__branch"

    @transaction.atomic
    def post(self, request):
        from .services import _lock_batch

        number = serializers.IntegerField(min_value=0, max_value=2147483647)
        batch = _lock_batch(
            number.run_validation(request.data.get("batch")), request.user
        )
        loc = StorageLocation.objects.filter(
            pk=number.run_validation(request.data.get("location")),
            branch_id=batch.branch_id,
            is_active=True,
        ).first()
        if not loc:
            raise NotFound("Location unavailable.")
        expected = batch.allocations.filter(
            Q(location=loc) | Q(location__parent=loc) | Q(location__parent__parent=loc)
        ).aggregate(n=Sum("quantity", default=0))["n"]
        if expected != number.run_validation(request.data.get("expected")):
            raise serializers.ValidationError("Stock changed. Refresh and count again.")
        check = StockVerification.objects.create(
            batch=batch,
            location=loc,
            expected=expected,
            checked_by=request.user,
            counted=number.run_validation(request.data.get("counted")),
        )
        self.audit(request, "create", check.pk)
        return Response(
            {"success": True, "data": self.serializer_class(check).data}, status=201
        )
