import { ENDPOINTS } from "../../../api/endpoints.js";
import { day, label, money } from "../../shared/reports/metrics.js";

const common = { branch_name: "Branch", supplier_name: "Supplier" };
const total = (rows, key) => money(rows.reduce((sum, row) => sum + Math.round(row[key] * 100), 0) / 100);
const status = value => label(value?.toLowerCase());

export function itemDetails(item) {
  const extra = item.free_qty ? " + " + item.free_qty + " free" : "";
  return [item.batch_no, item.qty + extra + " × " + money(item.purchase_price ?? item.unit_price)].join(" · ");
}

function rows(records) {
  return records.map(row => ({
    ...row, status: status(row.status), invoice_number: row.invoice_details?.invoice_number || row.transaction_no,
    history: row.transactions?.map(entry => [
      day(entry.transaction_date), entry.transaction_no, entry.transaction_type === "REVERSAL" ? "Reversal" : "",
      entry.payment_method.replaceAll("_", " "), money(entry.amount), entry.reference_no,
    ].filter(Boolean).join(" · ")).join(", ") || "—",
    batch_no: row.items?.map(item => item.batch_no || "—").join(", ") || "—",
    lines: row.items?.map(item => [item.product_name, itemDetails(item)].join(" · ")).join(", "),
    units: row.items?.reduce((sum, item) => sum + item.qty + item.free_qty, 0),
  }));
}

export const purchases = {
  "purchases-list": {
    endpoint: ENDPOINTS.PURCHASES, filename: "purchases", action: "Add purchase",
    subtitle: "Receive stock from suppliers and review invoice totals.",
    columns: { date: "Date", transaction_no: "Purchase", invoice_number: "Invoice number", ...common,
      lines: "Items and batches", batch_no: "Batch number", units: "Units", total_amount: "Amount", status: "Status" },
    currency: ["total_amount"], rows,
    stats(records) {
      const posted = records.filter(row => row.status === "Posted");
      return [["Purchases", records.length], ["Posted", posted.length],
        ["Units received", posted.reduce((n, row) => n + row.units, 0)], ["Posted amount", total(posted, "total_amount")]];
    },
  },
  "purchase-returns": {
    endpoint: ENDPOINTS.PURCHASE_RETURNS, filename: "purchase-returns", action: "Return stock",
    subtitle: "Review returns to suppliers. Return values are tracked separately from bill payments.",
    columns: { date: "Date", return_no: "Return", ...common, lines: "Items and batches", batch_no: "Batch number",
      units: "Units", total_amount: "Value", status: "Status", remarks: "Reason" },
    currency: ["total_amount"], rows,
    stats(records) {
      const completed = records.filter(row => row.status === "Completed");
      return [["Returns", records.length], ["Completed", completed.length],
        ["Units returned", completed.reduce((n, row) => n + row.units, 0)], ["Return value", total(completed, "total_amount")]];
    },
  },
  "purchase-payments": {
    endpoint: ENDPOINTS.PAYMENTS, filename: "purchase-payments", action: "Record payment",
    subtitle: "Track supplier bills, payments and outstanding balances.",
    columns: { date: "Bill date", payment_no: "Bill", reference_no: "Reference", ...common, amount: "Bill amount",
      paid_amount: "Paid", due_amount: "Due", status: "Status", history: "Payment history" },
    currency: ["amount", "paid_amount", "due_amount"], rows,
    stats: records => [["Bills", records.length], ["Billed", total(records, "amount")],
      ["Paid", total(records, "paid_amount")], ["Due", total(records, "due_amount")]],
  },
};

export function purchaseTotal(items) {
  return items.reduce((sum, item) => {
    const grossPaise = Math.round(Number(item.purchase_price || 0) * 100) * Number(item.qty || 0);
    const discounted = grossPaise * (1 - Number(item.discount || 0) / 100);
    return sum + Math.round(discounted * (1 + Number(item.gst || 0) / 100) + 1e-8);
  }, 0) / 100;
}

// Offer a preview only when the readable rates agree and the bill reconciles.
export function suggestInvoiceRates(lines, printedTotal) {
  if (!(Number(printedTotal) > 0)) return null;
  const missing = value => value == null || value === "";
  const incomplete = line => missing(line.discount) || missing(line.gst);
  const affected = lines.filter(incomplete);
  if (!affected.length || lines.length - affected.length < 2) return null;

  const example = lines.find(line => !incomplete(line));
  const discount = Number(example.discount);
  const gst = Number(example.gst);
  if (![discount, gst].every(rate => rate >= 0 && rate <= 100)) return null;
  if (lines.some(line => !line.name || !(Number(line.qty) > 0) || !(Number(line.purchase_price) > 0)
    || (!missing(line.discount) && Number(line.discount) !== discount)
    || (!missing(line.gst) && Number(line.gst) !== gst))) return null;

  const filled = lines.map(line => incomplete(line) ? {
    ...line,
    discount: missing(line.discount) ? example.discount : line.discount,
    gst: missing(line.gst) ? example.gst : line.gst,
  } : line);
  const total = purchaseTotal(filled);
  if (Math.abs(Math.round((total - Number(printedTotal)) * 100)) > 100) return null;
  return { discount, gst, filled, total, count: affected.length };
}

// Match only unique, exact names. Similar medicines can have different strengths.
function normalizedName(name) {
  return String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function invoiceLines(items, products) {
  // Build once per invoice. Duplicate names require manual selection.
  const productIds = new Map();
  for (const product of products) {
    const name = normalizedName(product.name);
    if (name) productIds.set(name, productIds.has(name) ? "" : String(product.id));
  }
  return items.map(item => ({
    ...item,
    product: productIds.get(normalizedName(item.name)) || "",
    sale_price: undefined,
    loose_sale_allowed: "false",
    units_per_pack: "1",
  }));
}

export const supplierDetails = [
  ["name", "Supplier name", 255],
  ["phone", "Supplier phone", 15, "tel"],
  ["alternate_phone", "Alternate phone", 15, "tel"],
  ["email", "Supplier email", 254, "email"],
  ["contact_person", "Contact person", 255],
  ["gst_no", "GSTIN", 20],
  ["drug_license_no", "Drug licence number", 50],
  ["city", "City", 100],
  ["state", "State", 100],
  ["pincode", "PIN code", 10],
  ["address", "Supplier address", 1000],
];

export const scannedSupplier = scan => Object.fromEntries(
  supplierDetails.map(([key]) => [key, scan[key === "name" ? "supplier" : "supplier_" + key] || ""]),
);

const compact = value => String(value || "").toLowerCase().replace(/\s/g, "");

export function supplierDisplay(key, saved, printed) {
  const master = saved?.[key]?.trim();
  const invoice = printed[key]?.trim();
  if (!master && !invoice) return null;
  return {
    value: master || invoice,
    conflict: master && invoice && compact(master) !== compact(invoice) ? invoice : "",
  };
}

// Supplier OCR often joins words. Never collapse spaces in medicine names.
export function supplierForScan(scan, suppliers) {
  const matches = suppliers.filter(row =>
    (scan.supplier_gst_no && compact(row.gst_no) === compact(scan.supplier_gst_no)) ||
    (scan.supplier_phone && row.phone === scan.supplier_phone) ||
    (scan.supplier && compact(row.name) === compact(scan.supplier)));
  if (matches.length > 1) return "";
  return matches.length ? String(matches[0].id) : "new";
}

// An unset price follows MRP. An empty string means the user cleared the field.
export function packSalePrice(line) {
  return line.sale_price ?? line.mrp ?? "";
}

export function purchasePayload(form, lines, reviewId, reviewed) {
  const { supplier, supplierDraft, ...invoice } = form;
  if (!invoice.due_date) delete invoice.due_date;
  const supplierFields = supplier === "new"
    ? { new_supplier: Object.fromEntries(Object.entries(supplierDraft).filter(([, value]) => value.trim())) }
    : { supplier };
  const items = lines.map(line => ({
    ...line,
    sale_price: packSalePrice(line),
    loose_sale_allowed: line.loose_sale_allowed === "true",
  }));
  return { ...invoice, ...supplierFields, reviewed, invoice_scan: reviewId, items };
}
