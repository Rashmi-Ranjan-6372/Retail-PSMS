import test from "node:test";
import assert from "node:assert/strict";
import { purchaseTotal, purchases, suggestInvoiceRates } from "./catalog.js";
import { inventoryRows } from "../inventory/catalog.js";
import { money } from "../../shared/reports/metrics.js";

test("calculate invoice totals in paise without charging for free units", () => {
  assert.equal(purchaseTotal([{ qty: "1" }]), 0);
  assert.equal(purchaseTotal([
    { qty: "3", purchase_price: "11.10", free_qty: "2" },
    { qty: "2", purchase_price: "0.35" },
  ]), 34);
});

test("purchase stock includes free units and excludes cancelled invoices", () => {
  const report = purchases["purchases-list"];
  const items = [{ product_name: "Sample", batch_no: "A01", qty: 4, free_qty: 2, purchase_price: "5.00" }];
  const rows = inventoryRows(report, ["POSTED", "CANCELLED"].map(status => ({ items, total_amount: "20.00", status })));
  assert.equal(report.stats(rows)[2][1], 6);
  assert.equal(report.stats(rows)[3][1], money(20));
  assert.match(rows[0].lines, /A01/);
  assert.equal(rows[0].batch_no, "A01");
  const returns = inventoryRows(purchases["purchase-returns"], [{ items }]);
  assert.equal(returns[0].batch_no, "A01");
});

test("supplier payments show amounts and individual references", () => {
  const report = purchases["purchase-payments"];
  const [row] = inventoryRows(report, [{
    amount: "35.20", paid_amount: "12.20", due_amount: "23", status: "PARTIAL",
    transactions: [{ transaction_type: "PAYMENT", transaction_no: "PT-01", amount: "12.20",
      payment_method: "UPI", transaction_date: "2026-12-15", reference_no: "BANK-1" }],
  }]);
  assert.match(row.history, /PT-01.*UPI.*BANK-1/);
  assert.equal(report.stats([row])[3][1], money(23));
});

test("reviewing scanned lines does not guess a strength or allow loose sales by default", async () => {
  const { invoiceLines } = await import("./catalog.js");
  const products = [{ name: "Dresin Oint", id: 7 }, { name: "Tablet", id: 8 }, { name: "Tablet", id: 9 }];
  const lines = invoiceLines([{ name: "DRESIN OINT" }, { name: "Tablet" }, { name: "Missing" }], products);
  assert.deepEqual(lines.map(line => line.product), ["7", "", ""]);
  assert.equal(lines[2].name, "Missing");
  assert.equal(lines[0].loose_sale_allowed, "false");
  assert.equal(purchaseTotal([{ qty: 6, purchase_price: 110, discount: 3, gst: 5 }]), 672.21);
});

test("show saved supplier details once, keep conflicts and hide empty fields", async () => {
  const { supplierDisplay } = await import("./catalog.js");
  const saved = { name: "Example Pharma", phone: "123", city: "Pune" };
  const printed = { name: "EXAMPLEPHARMA", phone: "456", state: "Maharashtra" };
  assert.deepEqual(supplierDisplay("name", saved, printed), { value: saved.name, conflict: "" });
  assert.deepEqual(supplierDisplay("phone", saved, printed), { value: "123", conflict: "456" });
  assert.equal(supplierDisplay("city", saved, printed).value, "Pune");
  assert.equal(supplierDisplay("state", saved, printed).value, "Maharashtra");
  assert.equal(supplierDisplay("alternate_phone", saved, printed), null);
});

test("supplier review maps scanned details and matches GSTIN", async () => {
  const { scannedSupplier, supplierForScan } = await import("./catalog.js");
  const scan = { supplier: "Sunrise", supplier_gst_no: "27ABCDE1234F1Z5",
    supplier_drug_license_no: "MH-123", supplier_address: "Main Road" };
  const draft = scannedSupplier(scan);
  assert.equal(draft.drug_license_no, "MH-123");
  assert.equal(draft.address, "Main Road");
  assert.equal(draft.email, "");
  assert.equal(supplierForScan(scan, [{ id: 3, gst_no: "27abcde1234f1z5" }]), "3");
});

test("invoice drafts match suppliers and send master fields only for new records", async () => {
  const { supplierForScan, purchasePayload } = await import("./catalog.js");
  const suppliers = [{ id: 1, name: "Main Supplier", phone: "1234567890" }];
  assert.equal(supplierForScan({ supplier: "MAINSUPPLIER" }, suppliers), "1");
  assert.equal(supplierForScan({ supplier: "Other" }, suppliers), "new");
  const form = { supplier: "new", supplierDraft: { name: "Other", phone: "9876543210", email: "sales@example.org", gst_no: "" } };
  const line = { product: "4", batch_no: "AB16" };
  const draft = purchasePayload(form, [line], "scan", true);
  assert.equal(draft.new_supplier.name, "Other");
  assert.equal(draft.new_supplier.email, "sales@example.org");
  assert.equal(draft.new_supplier.gst_no, undefined);
  assert.equal(draft.items[0].product, "4");
  assert.equal("manufacture_date" in draft.items[0], false);
  assert.equal(draft.items[0].new_product, undefined);
  const existing = purchasePayload({ ...form, supplier: "1" }, [{ ...line, product: "4" }], "scan", true);
  assert.equal(existing.new_supplier, undefined);
  assert.equal(existing.supplierDraft, undefined);
  assert.equal(existing.items[0].new_product, undefined);
});

test("suggest rates only when all readable values agree and the bill reconciles", () => {
  const lines = [660, 330, 63.31, 836.64, 110.30, 81.64, 344.29, 378.70, 130.71, 135.62]
    .map((purchase_price, i) => ({
      name: "Item " + (i + 1), purchase_price, qty: 1,
      discount: [5, 7, 8, 9].includes(i) ? "" : "3.0",
      gst: [5, 7, 8, 9].includes(i) ? "" : "5",
    }));
  assert.equal(purchaseTotal(lines), 3114.59);
  const suggestion = suggestInvoiceRates(lines, "3128.00");
  assert.equal(suggestion.count, 4);
  assert.equal(suggestion.total, 3128.04);
  assert.equal(lines[5].discount, "");
  assert.equal(suggestion.filled[5].gst, "5");
  assert.equal(suggestInvoiceRates(lines, "3100.00"), null);
  lines[5].gst = "0";
  assert.equal(suggestInvoiceRates(lines, "3128.00"), null);
});

test("sale price follows MRP until edited and can be linked again", async () => {
  const { invoiceLines, purchasePayload } = await import("./catalog.js");
  const price = line => purchasePayload({}, [line]).items[0].sale_price;
  assert.equal(price({ mrp: "100" }), "100");
  const [line] = invoiceLines([{ mrp: "100" }], []);
  assert.equal(price(line), "100");
  line.mrp = "110";
  assert.equal(price(line), "110");
  line.sale_price = "90";
  line.mrp = "120";
  assert.equal(price(line), "90");
  assert.equal(price({ ...line, sale_price: "" }), "");
  assert.equal(price({ ...line, sale_price: undefined }), "120");
});
