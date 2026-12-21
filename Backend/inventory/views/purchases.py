import base64
import json
from hashlib import sha256
import subprocess
from datetime import timedelta
from decimal import Decimal
from io import BytesIO
from ipaddress import IPv4Address, IPv4Network
from urllib.parse import urlparse

import qrcode
from django.conf import settings
from django.core import signing
from django.core.exceptions import ValidationError as ModelError
from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction
from django.db.models import F, Prefetch
from django.http import FileResponse
from django.shortcuts import get_object_or_404, render
from django.urls import reverse
from django.utils import timezone
from PIL import Image
from rest_framework import serializers
from rest_framework.generics import ListCreateAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from branches.mixins import BranchFilterMixin
from inventory.access import active_branches, check_inventory_write
from inventory.fsm import RETURN, next_state
from inventory.models import (
    InvoiceScan,
    SupplierInvoiceFile,
    Payment,
    PurchaseReturn,
    PurchaseReturnItem,
    StockBatch,
    StockTransaction,
    StockTransactionItem,
)
from inventory.models.constants import PAYMENT_METHOD, RETURN_CONDITION
from inventory.serializers.purchase_return_serializers import PurchaseReturnSerializer
from inventory.serializers.stock_transaction_serializers import (
    StockTransactionSerializer,
)
from inventory.services.invoice_ocr_service import (
    SUPPLIER_FIELDS,
    extract_invoice,
    normalize_invoice,
    parse_supplier_text,
)
from inventory.services.purchase_return_item_service import process_purchase_return_item
from inventory.services.purchase_service import (
    create_purchase,
    validate_purchase_supplier,
)
from masters.models import Category, Manufacturer, Product, Supplier
from masters.serializers.products_serializers import ProductSerializer
from masters.serializers.suppliers_serializers import SupplierSerializer
from accounts.models import Retailer
from accounts.views import create_audit_log
from subscriptions.utils import validate_product_subscription


class NewSupplierInput(serializers.ModelSerializer):
    class Meta:
        model = Supplier
        fields = ("name", "phone", *SUPPLIER_FIELDS)


class NewProductInput(serializers.Serializer):
    name = serializers.CharField(max_length=255)
    category = serializers.IntegerField(min_value=1)
    manufacturer = serializers.IntegerField(min_value=1)
    strength = serializers.CharField(max_length=100, allow_blank=True, default="")
    prescription_required = serializers.BooleanField(required=True)


class PurchaseLine(serializers.Serializer):
    product = serializers.IntegerField(min_value=1, required=False)
    new_product = NewProductInput(required=False)
    loose_sale_allowed = serializers.BooleanField(default=False)
    units_per_pack = serializers.IntegerField(min_value=1, max_value=10000, default=1)
    discount = serializers.DecimalField(
        max_digits=5, decimal_places=2, min_value=0, max_value=100, default=0
    )
    gst = serializers.DecimalField(
        max_digits=5, decimal_places=2, min_value=0, max_value=100, default=0
    )
    hsn = serializers.CharField(max_length=20, allow_blank=True, required=False)
    unit = serializers.CharField(max_length=50, allow_blank=True, required=False)
    batch_no = serializers.CharField(max_length=50)
    expiry_date = serializers.DateField()
    manufacture_date = serializers.DateField(required=False, allow_null=True)
    qty = serializers.IntegerField(min_value=1)
    free_qty = serializers.IntegerField(min_value=0, default=0)
    purchase_price = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0.01")
    )
    sale_price = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0")
    )
    mrp = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0.01")
    )


class PurchaseInput(serializers.Serializer):
    branch = serializers.IntegerField(min_value=1)
    supplier = serializers.IntegerField(min_value=1, required=False)
    new_supplier = NewSupplierInput(required=False)
    reference_no = serializers.CharField(
        max_length=50, required=False, allow_blank=True
    )
    remarks = serializers.CharField(required=False, allow_blank=True)
    payment_method = serializers.ChoiceField(choices=PAYMENT_METHOD)
    items = PurchaseLine(many=True, allow_empty=False)
    invoice_scan = serializers.UUIDField(required=False)
    invoice_date = serializers.DateField(required=False)
    bill_total = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0.01"), required=False
    )
    reviewed = serializers.BooleanField(default=False)

    def validate(self, data):
        if ("supplier" in data) == ("new_supplier" in data):
            raise serializers.ValidationError(
                "Select an existing supplier or complete the new supplier details."
            )
        for index, item in enumerate(data["items"], 1):
            if ("product" in item) == ("new_product" in item):
                raise serializers.ValidationError(
                    f"Item {index}: choose a product or complete the new product details."
                )
        if "invoice_scan" not in data:
            if not data.get("reference_no"):
                raise serializers.ValidationError("Enter the supplier invoice number.")
            if "new_supplier" in data or any(
                "new_product" in item for item in data["items"]
            ):
                raise serializers.ValidationError(
                    "New master records require a reviewed invoice scan."
                )
        if "invoice_scan" in data or "bill_total" in data or "invoice_date" in data:
            if (
                not data["reviewed"]
                or "invoice_date" not in data
                or "bill_total" not in data
            ):
                raise serializers.ValidationError(
                    "Verify the supplier, invoice date, total and every line before receiving stock."
                )
            if data["invoice_date"] > timezone.localdate():
                raise serializers.ValidationError(
                    "Invoice date cannot be in the future."
                )
        return data


class ReturnInput(serializers.Serializer):
    batch = serializers.IntegerField(min_value=1)
    qty = serializers.IntegerField(min_value=1)
    return_condition = serializers.ChoiceField(choices=RETURN_CONDITION)
    remarks = serializers.CharField(max_length=255)


def generated_invoice_number(scan):
    return scan.result.get("invoice_number") or "INV-" + scan.pk.hex[:16].upper()


def save_invoice_masters(request, branch, data):
    retailer = Retailer.objects.select_for_update().get(pk=request.user.retailer_id)
    context = {"request": request, "retailer": retailer, "invoice_branch": branch}
    new_supplier = data.pop("new_supplier", None)
    if new_supplier:
        supplier_form = SupplierSerializer(
            data={**new_supplier, "branches": [branch.pk]},
            context=context,
        )
        supplier_form.is_valid(raise_exception=True)
        supplier = supplier_form.save()
        data["supplier"] = supplier.pk
        create_audit_log(
            request.user,
            "create",
            "Supplier",
            supplier.pk,
            f"Created supplier {supplier.name} from invoice",
            request,
        )

    created_products = {}
    for index, item in enumerate(data["items"], 1):
        details = item.pop("new_product", None)
        if not details:
            continue
        identity = (
            details["name"].casefold(),
            details["manufacturer"],
            details["strength"].casefold(),
        )
        product = created_products.get(identity)
        if product:
            if (
                product.category_id != details["category"]
                or product.prescription_required != details["prescription_required"]
            ):
                raise serializers.ValidationError(
                    f"Item {index}: conflicting details for {product.name}."
                )
        else:
            product_form = ProductSerializer(data=details, context=context)
            if not product_form.is_valid():
                message = next(iter(product_form.errors.values()))[0]
                raise serializers.ValidationError(f"Item {index}: {message}")
            validate_product_subscription(retailer)
            product = product_form.save(retailer=retailer)
            created_products[identity] = product
            create_audit_log(
                request.user,
                "create",
                "Product",
                product.pk,
                f"Created product {product.name} from invoice",
                request,
            )
        item["product"] = product.pk


# =====================================================
# Review purchases or receive a verified supplier invoice.
# =====================================================
class InvoiceCheck(serializers.Serializer):
    branch = serializers.IntegerField(min_value=1)
    supplier = serializers.IntegerField(min_value=1, required=False)
    reference_no = serializers.CharField(
        max_length=50, required=False, allow_blank=True
    )
    invoice_number = serializers.CharField(
        max_length=50, required=False, allow_blank=True
    )


def invoice_conflict(purchases, data):
    if (
        data.get("invoice_number")
        and purchases.filter(
            invoice_details__invoice_number=data["invoice_number"]
        ).exists()
    ):
        return {
            "code": "duplicate_file",
            "detail": "This invoice file was already received at this branch. Check stock history or discard this scan.",
        }
    if (
        data.get("supplier")
        and data.get("reference_no")
        and purchases.filter(
            supplier_id=data["supplier"], reference_no__iexact=data["reference_no"]
        ).exists()
    ):
        return {
            "code": "duplicate_reference",
            "detail": "This supplier invoice already exists at this branch. Check the supplier and invoice number against the bill.",
        }


class PurchaseListCreateView(BranchFilterMixin, ListCreateAPIView):
    permission_classes = [IsAuthenticated, IsAdmin]
    serializer_class = StockTransactionSerializer
    queryset = (
        StockTransaction.objects.filter(transaction_type="PURCHASE")
        .select_related(
            "branch",
            "supplier",
        )
        .prefetch_related("items__product", "items__batch")
    )

    def list(self, request, *args, **kwargs):
        if request.query_params.get("check_invoice") == "1":
            check = InvoiceCheck(data=request.query_params)
            check.is_valid(raise_exception=True)
            data = check.validated_data
            purchases = self.get_queryset().filter(branch_id=data["branch"])
            return Response(invoice_conflict(purchases, data) or {})
        if request.query_params.get("product_options") == "1":
            check_inventory_write(request.user)
            active = {"retailer": request.user.retailer, "is_active": True}
            return Response(
                {
                    "categories": list(
                        Category.objects.filter(**active).values("id", "name")
                    ),
                    "manufacturers": list(
                        Manufacturer.objects.filter(**active).values("id", "name")
                    ),
                }
            )
        return super().list(request, *args, **kwargs)

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        user = request.user
        check_inventory_write(user)
        form = PurchaseInput(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        scan_id = data.pop("invoice_scan", None)
        if scan_id:
            scan = (
                InvoiceScan.objects.select_for_update()
                .filter(
                    pk=scan_id,
                    requested_by=user,
                    branch_id=data["branch"],
                    branch__in=permitted_scan_branches(user),
                    expires_at__gt=timezone.now(),
                )
                .first()
            )
            if not scan or not scan.files.exists():
                raise serializers.ValidationError(
                    "Invoice upload unavailable. Scan it again for this branch."
                )
            data["invoice_number"] = generated_invoice_number(scan)
            data["reference_no"] = data.get("reference_no") or data["invoice_number"]
            conflict = invoice_conflict(
                self.queryset.filter(retailer=user.retailer, branch=scan.branch),
                {"invoice_number": data["invoice_number"]},
            )
            if conflict:
                raise serializers.ValidationError(conflict)
            save_invoice_masters(request, scan.branch, data)

        supplier = (
            Supplier.objects.select_for_update()
            .filter(
                retailer=user.retailer,
                pk=data["supplier"],
            )
            .first()
        )
        if not supplier:
            raise serializers.ValidationError("Select a supplier from your retailer.")
        branch = supplier.branches.filter(
            pk=data["branch"], retailer=user.retailer
        ).first()
        if not branch:
            raise serializers.ValidationError(
                "The supplier is not assigned to this branch."
            )
        conflict = invoice_conflict(
            self.queryset.filter(retailer=user.retailer, branch=branch),
            {"supplier": supplier.pk, "reference_no": data["reference_no"]},
        )
        if conflict:
            raise serializers.ValidationError(conflict)
        invoice_details = json.loads(json.dumps(data, cls=DjangoJSONEncoder))
        products = Product.objects.filter(retailer=user.retailer).in_bulk(
            [item["product"] for item in data["items"]]
        )
        for item in data["items"]:
            item["product"] = products.get(item["product"])
        try:
            purchase = create_purchase(
                retailer=user.retailer,
                created_by=user,
                supplier=supplier,
                branch=branch,
                items=data["items"],
                remarks=data.get("remarks"),
            )
            purchase.reference_no = data["reference_no"]
            if "bill_total" in data:
                rounding = data["bill_total"] - purchase.total_amount
                if abs(rounding) > Decimal("1.00"):
                    raise serializers.ValidationError(
                        "Bill total differs by more than ₹1. Check quantities, rates, discounts and GST."
                    )
                invoice_details["rounding"] = str(rounding)
                purchase.total_amount = data["bill_total"]
            purchase.invoice_details = invoice_details
            purchase.save(
                update_fields=["reference_no", "invoice_details", "total_amount"]
            )

            if scan_id:
                if not scan.files.update(purchase=purchase, scan=None):
                    raise serializers.ValidationError(
                        "Invoice already used. Refresh and try again."
                    )
                scan.delete()
            Payment.objects.create(
                retailer=user.retailer,
                branch=branch,
                supplier=supplier,
                created_by=user,
                amount=purchase.total_amount,
                payment_method=data["payment_method"],
                reference_no=purchase.transaction_no,
                remarks=data["reference_no"],
            )
        except (ValueError, ModelError) as exc:
            raise serializers.ValidationError(str(exc)) from exc
        return Response(self.get_serializer(purchase).data, status=201)


# =====================================================
# Return stock from a supplier batch.
# =====================================================
class PostPurchaseReturnView(BranchFilterMixin, APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    @transaction.atomic
    def post(self, request):
        user = request.user
        check_inventory_write(user)
        form = ReturnInput(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        batch = (
            self.filter_queryset_by_user(StockBatch.objects.select_for_update())
            .filter(
                pk=data["batch"],
                retailer=user.retailer,
                branch__is_active=True,
                branch__deleted_at=None,
            )
            .first()
        )
        if not batch or not batch.supplier_id:
            raise serializers.ValidationError(
                "Choose a supplier batch from an active branch."
            )
        qty = data["qty"]
        if qty > batch.available_qty:
            raise serializers.ValidationError(
                "Return quantity exceeds available stock."
            )
        scope = dict(retailer=user.retailer, branch=batch.branch, created_by=user)
        try:
            validate_purchase_supplier(user.retailer, batch.branch, batch.supplier)
            record = PurchaseReturn.objects.create(
                **scope,
                supplier=batch.supplier,
                remarks=data["remarks"],
            )
            item = PurchaseReturnItem.objects.create(
                **scope,
                purchase_return=record,
                product=batch.product,
                batch=batch,
                unit_price=batch.purchase_price,
                qty=qty,
                return_condition=data["return_condition"],
            )
            process_purchase_return_item(item)
            record.refresh_from_db()
            record.status = next_state(RETURN, record.status, "complete")
            record.save(update_fields=["status", "updated_at"])
            movement = StockTransaction.objects.create(
                **scope,
                transaction_type="PURCHASE_RETURN",
                reference_no=record.return_no,
                supplier=batch.supplier,
                total_amount=record.total_amount,
                remarks=record.remarks,
            )
            batch.refresh_from_db()
            StockTransactionItem.objects.create(
                **scope,
                transaction=movement,
                product=batch.product,
                batch=batch,
                movement_type="OUT",
                qty=qty,
                purchase_price=batch.purchase_price,
                sale_price=batch.sale_price,
                expiry_date=batch.expiry_date,
                available_after=batch.available_qty,
            )
        except (ValueError, ModelError) as exc:
            raise serializers.ValidationError(str(exc)) from exc
        return Response(PurchaseReturnSerializer(record).data, status=201)


def phone_upload_origin(request):
    """Allow HTTPS normally, or an explicitly configured private LAN in development."""
    configured = settings.INVOICE_UPLOAD_ORIGIN
    origin = configured or request.build_absolute_uri("/").rstrip("/")
    address = urlparse(origin)
    if not address.hostname or address.hostname in (
        "localhost",
        "127.0.0.1",
        "::1",
        "0.0.0.0",
    ):
        return None
    if address.scheme == "https":
        return origin
    if not (settings.DEBUG and configured and address.scheme == "http"):
        return None

    try:
        host = IPv4Address(address.hostname)
    except ValueError:
        return None
    private_networks = ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
    if any(host in IPv4Network(network) for network in private_networks):
        return origin
    return None


def permitted_scan_branches(user):
    branches = active_branches(user.retailer)
    if user.role != "superadmin":
        return branches.filter(pk=user.branch_id)
    return branches


# =====================================================
# Start a private scan and return its results to the buyer.
# =====================================================
def start_phone_scan(request, branch, use_vision, *, prescription=False):
    now = timezone.now()
    InvoiceScan.objects.filter(expires_at__lte=now).delete()
    scan = InvoiceScan.objects.create(
        requested_by=request.user,
        branch=branch,
        use_vision=use_vision,
        result={"prescription": True} if prescription else {},
        expires_at=now + timedelta(minutes=10),
    )
    route = "prescription-upload" if prescription else "invoice-upload"
    token = signing.dumps(str(scan.pk), salt=route)
    upload_path = reverse(route)
    origin = phone_upload_origin(request)
    # Keep the upload credential out of server access logs and referrer headers.
    qr_image = None
    if origin:
        link = origin + upload_path + "#" + token + (";vision" if use_vision else "")
        buffer = BytesIO()
        qrcode.make(link).save(buffer, format="PNG")
        qr_image = base64.b64encode(buffer.getvalue()).decode()
    response = Response(
        {
            "id": scan.pk,
            "token": token,
            "qr": qr_image,
            "local_http": bool(origin and origin.startswith("http://")),
            "expires_at": scan.expires_at,
            "use_vision": use_vision,
        }
    )
    response["Cache-Control"] = "no-store"
    return response


class InvoiceScanView(APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    def post(self, request, scan_id=None):
        check_inventory_write(request.user)
        branch_id = serializers.IntegerField(min_value=1).run_validation(
            request.data.get("branch")
        )
        branch = get_object_or_404(permitted_scan_branches(request.user), pk=branch_id)
        # Older clients can still request vision after the server key is removed.
        use_vision = request.data.get("use_vision") is True and bool(
            settings.OPENAI_API_KEY.strip()
        )

        return start_phone_scan(request, branch, use_vision)

    def get(self, request, scan_id=None):
        if scan_id is None:
            return Response({"vision_available": bool(settings.OPENAI_API_KEY.strip())})

        scan = get_object_or_404(
            InvoiceScan.objects.select_related("branch"),
            pk=scan_id,
            requested_by=request.user,
            branch__in=permitted_scan_branches(request.user),
            expires_at__gt=timezone.now(),
        )
        result = scan.result
        if result.get("prescription"):
            return Response(status=404)
        if result and result.get("text"):
            # Recover missed rows from pending scans without uploading the bill again.
            parsed = parse_supplier_text(result["text"])
            for field in SUPPLIER_FIELDS:
                key = "supplier_" + field
                result.setdefault(key, parsed[key])
            if len(parsed["items"]) > len(result["items"]):
                # Keep the original file fingerprint and supplier details.
                result["items"] = normalize_invoice(parsed)["items"]
        if result:
            result = {
                **result,
                "branch": scan.branch_id,
                "invoice_number": generated_invoice_number(scan),
            }
            if request.query_params.get("review") == "1":
                active = {"retailer": request.user.retailer, "is_active": True}
                # Send only the fields used by review, never the full catalogue during polling.
                result["branch_name"] = scan.branch.name
                result["products"] = list(
                    Product.objects.filter(**active)
                    .order_by("name", "id")
                    .values(
                        "id",
                        "name",
                        "strength",
                        manufacturer_name=F("manufacturer__name"),
                    )
                )
                result["suppliers"] = list(
                    Supplier.objects.filter(
                        **active,
                        branches=scan.branch,
                        deleted_at__isnull=True,
                    ).values("id", "name", "phone", *SUPPLIER_FIELDS)
                )
        response = Response({"result": result or None, "processing": scan.claimed})
        response["Cache-Control"] = "no-store"
        return response

    def delete(self, request, scan_id):
        InvoiceScan.objects.filter(
            pk=scan_id, requested_by=request.user, result__prescription__isnull=True
        ).delete()
        return Response(status=204)


# =====================================================
# Accept a one-time upload. The phone cannot read or post stock.
# =====================================================
class InvoiceUploadView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return render(request, "inventory/invoice_upload.html")

    def post(self, request):
        token = request.headers.get("X-Invoice-Token") or request.data.get("token")
        if not isinstance(token, str):
            return Response({"detail": "Upload link required."}, status=403)
        try:
            scan_id = signing.loads(token, salt="invoice-upload", max_age=600)
        except signing.BadSignature:
            return Response({"detail": "Invalid or expired upload link."}, status=403)

        scans = InvoiceScan.objects.filter(pk=scan_id, expires_at__gt=timezone.now())
        if not scans.filter(claimed=False).update(claimed=True):
            return Response(
                {"detail": "This link expired or was already used."}, status=410
            )
        scan = scans.first()
        if not scan:
            return Response(status=410)
        try:
            pages = request.FILES.getlist("pages")
            result = extract_invoice(pages, scan.use_vision)
        except (
            ValueError,
            OSError,
            subprocess.SubprocessError,
            Image.DecompressionBombError,
        ):
            result = {
                "error": "Could not read the invoice. Check file type, size, and server OCR tools."
            }
        if "error" in result:
            scans.update(result=result)
            return Response({"detail": result["error"]}, status=400)
        fingerprint = sha256()
        for page in pages:
            page.seek(0)
            for chunk in page.chunks():
                fingerprint.update(chunk)
        result["invoice_number"] = "INV-" + fingerprint.hexdigest()[:16].upper()
        # The QR expires after ten minutes. Allow time to verify a long invoice.
        with transaction.atomic():
            if not scans.update(
                result=result, expires_at=timezone.now() + timedelta(hours=2)
            ):
                return Response(status=410)
            for page in pages:
                page.seek(0)
                SupplierInvoiceFile.objects.create(
                    scan=scan, filename=page.name, content=page.read()
                )
        return Response({"success": True})


# =====================================================
# List supplier purchases or download an original invoice.
# =====================================================
class SupplierInvoiceView(APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request, supplier_id, file_id=None):
        user = request.user
        supplier = get_object_or_404(Supplier, pk=supplier_id, retailer=user.retailer)
        purchases = StockTransaction.objects.filter(
            retailer=user.retailer,
            supplier=supplier,
            transaction_type="PURCHASE",
            branch__retailer=user.retailer,
        )
        if user.role != "superadmin":
            purchases = purchases.filter(branch__in=permitted_scan_branches(user))

        if file_id:
            original = get_object_or_404(
                SupplierInvoiceFile, pk=file_id, purchase__in=purchases
            )
            response = FileResponse(
                BytesIO(original.content),
                as_attachment=True,
                filename=original.filename,
                content_type="application/octet-stream",
            )
            response["Cache-Control"] = "private, no-store"
            return response

        # Fetch filenames without loading every scanned image into memory.
        files = SupplierInvoiceFile.objects.defer("content").order_by("pk")
        purchases = purchases.select_related("branch").prefetch_related(
            Prefetch("invoice_files", queryset=files)
        )
        return Response(
            [
                {
                    "id": purchase.pk,
                    "reference": purchase.reference_no or purchase.transaction_no,
                    "branch": purchase.branch.name,
                    "date": purchase.invoice_details.get("invoice_date")
                    or timezone.localdate(purchase.created_at),
                    "total": str(purchase.total_amount),
                    "files": [
                        {"id": file.pk, "name": file.filename}
                        for file in purchase.invoice_files.all()
                    ],
                }
                for purchase in purchases
            ]
        )
