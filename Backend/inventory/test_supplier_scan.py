from django.test import SimpleTestCase

from inventory.services.invoice_ocr_service import (
    normalize_invoice,
    parse_supplier_text,
)
from inventory.views.purchases_views import NewSupplierInput


class SupplierScanTests(SimpleTestCase):
    def test_noisy_unit_separator_keeps_the_row_and_readable_tax(self):
        row = "& 300490 ENZOMAC CM 5ML 5ml1 = MM-6009 09-27 1 497.05 378.70 378.70 9s20° 5"
        result = normalize_invoice(parse_supplier_text(row + "\nOLD MRP : 530.20"))
        self.assertEqual(len(result["items"]), 1)
        item = result["items"][0]
        self.assertEqual(item["name"], "ENZOMAC CM 5ML")
        self.assertEqual(item["unit"], "5ml")
        self.assertEqual(item["batch_no"], "MM-6009")
        self.assertEqual(item["purchase_price"], "378.70")
        self.assertEqual((item["discount"], item["gst"]), ("", "5"))

    def test_seller_header_stops_before_buyer(self):
        result = normalize_invoice(parse_supplier_text("""Supplier: Sunrise Pharma
Contact person: Alex
Phone: +91 98765 43210, 9876543211
Address: 12 Main Road
Second Floor, Mumbai 400001
GSTIN: 27ABCDE1234F1Z5 D.L. No: MH-123/456
Bill To: Buyer
Email: buyer@example.org
Phone: 1234567890"""))
        self.assertEqual(result["supplier_phone"], "9876543210")
        self.assertEqual(result["supplier_alternate_phone"], "9876543211")
        self.assertEqual(
            result["supplier_address"], "12 Main Road\nSecond Floor, Mumbai 400001"
        )
        self.assertEqual(result["supplier_pincode"], "400001")
        self.assertEqual(result["supplier_drug_license_no"], "MH-123/456")
        self.assertEqual(result["supplier_gst_no"], "27ABCDE1234F1Z5")
        self.assertEqual(result["supplier_contact_person"], "Alex")
        self.assertEqual(result["supplier_email"], "")

    def test_optional_supplier_fields(self):
        basic = {"name": "Sunrise Pharma", "phone": "9876543210"}
        self.assertTrue(NewSupplierInput(data=basic).is_valid())
        header = parse_supplier_text(
            "Email: sales@example.org\nCity: Mumbai State: Maharashtra"
        )
        details = dict(
            basic,
            email=header["supplier_email"],
            city=header["supplier_city"],
            state=header["supplier_state"],
        )
        form = NewSupplierInput(data=details)
        self.assertTrue(form.is_valid(), form.errors)
        self.assertEqual(form.validated_data["email"], "sales@example.org")
        self.assertEqual(form.validated_data["city"], "Mumbai")
        self.assertEqual(form.validated_data["state"], "Maharashtra")
