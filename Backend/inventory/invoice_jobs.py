from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from hashlib import sha256
from threading import BoundedSemaphore

from celery import shared_task
from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import close_old_connections, connections
from django.utils import timezone

from inventory.models import InvoiceScan
from inventory.services.invoice_ocr_service import extract_invoice


_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="invoice")
_slots = BoundedSemaphore(8)
PENDING = {"ocr_pending": True}
RUNNING = {"ocr_running": True}


@shared_task(ignore_result=True, soft_time_limit=540, time_limit=570)
def process_invoice(scan_id):
    scans = InvoiceScan.objects.filter(pk=scan_id, claimed=True, expires_at__gt=timezone.now())
    if not scans.filter(result=PENDING).update(result=RUNNING):
        return
    try:
        scan = scans.get()
        fingerprint = sha256()
        pages = []
        for file in scan.files.order_by("pk"):
            fingerprint.update(file.content)
            pages.append(SimpleUploadedFile(file.filename, file.content))
        result = extract_invoice(pages, scan.use_vision)
        result["invoice_number"] = "INV-" + fingerprint.hexdigest()[:16].upper()
    except Exception:
        # Never include the OCR provider response or invoice contents in errors.
        result = {"error": "Could not read the invoice. Check file type, size and OCR tools."}
    scans.filter(result=RUNNING, expires_at__gt=timezone.now()).update(
        result=result, expires_at=timezone.now() + timedelta(hours=2)
    )


def _run_local(scan_id):
    try:
        close_old_connections()
        process_invoice.run(scan_id)
    finally:
        connections.close_all()
        _slots.release()


def enqueue_invoice(scan_id):
    try:
        if settings.INVOICE_OCR_QUEUE == "celery":
            process_invoice.apply_async(args=[scan_id], queue="ocr", expires=600, retry=False)
        elif _slots.acquire(blocking=False):
            try:
                _pool.submit(_run_local, scan_id)
            except Exception:
                _slots.release()
                raise
        else:
            raise RuntimeError("Local invoice queue full")
    except Exception:
        InvoiceScan.objects.filter(pk=scan_id, result=PENDING).update(
            result={"error": "Invoice processing unavailable. Please start a new scan."}
        )
