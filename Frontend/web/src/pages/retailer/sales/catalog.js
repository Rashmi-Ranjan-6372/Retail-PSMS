import { ENDPOINTS } from "../../../api/endpoints.js";
import { day, label, money } from "../../shared/reports/metrics.js";

const methodLabels = { EXCHANGE: "Exchange credit", CASH: "Cash", UPI: "UPI", BANK_TRANSFER: "Bank Transfer", CARD: "Card" };
const paymentMethods = Object.values(methodLabels).filter(method => method !== methodLabels.EXCHANGE);
function paymentFields(codes) {
  const methods = codes.filter(Boolean).map(code => methodLabels[code] || code);
  return { methods, method: methods.join(", ") || "—" };
}

const display = value => label(value?.toLowerCase());
const sum = (rows, key) => money(rows.reduce((n, row) => n + Math.round(row[key] * 100), 0) / 100);
const lines = row => row.items.map(item =>
  [item.product_name, item.batch_no, item.qty + " × " + money(item.unit_price)].join(" · ")).join("\n");

export function returnLocations(record) {
  return (record.rack_placements ?? []).map(({ original_code, destination_code, quantity, restocked }) => {
    const source = original_code || "Unknown origin";
    if (!restocked) return quantity + " · " + source + " → Not restocked";
    if (!destination_code) return quantity + " · " + source + " → Unassigned";
    if (source === destination_code) return quantity + " · Back to " + source;
    return quantity + " · " + source + " → " + destination_code;
  }).join(" | ");
}

export const salesPages = {
  "sales-list": {
    paymentMethods: Object.values(methodLabels), dateLabel: "Invoice date",
    extraFields: ["rack_picks", "date", "methods", "id", "created_at", "lines", "previous_dues", "combined_paid_at_checkout"],
    endpoint: ENDPOINTS.SALES, filename: "sales", action: "New sale",
    subtitle: "Select an invoice number to view or print the customer bill, or download a copy. Outstanding balances include return credits.",
    columns: { issuedAt: "Invoice date", invoice_no: "Invoice", counter: "Counter", customer_name: "Customer", branch_name: "Branch",
      discount: "Discount", net_amount: "Invoice total", paid_amount: "Collected", method: "Method",
      outstanding: "Due", status: "Payment status" },
    currency: ["discount", "net_amount", "paid_amount", "outstanding"],
    rows: records => records.map(row => ({ ...row, paid_amount: row.collected_amount ?? row.paid_amount, ...paymentFields(row.payment_methods || []), issuedAt: invoiceDateTime(row), customer_name: row.customer_name || "Walk-in",
      lines: lines(row), status: display(row.status === "COMPLETED" ? row.balance_status : row.status) })),
    stats(records) {
      const posted = records.filter(row => !["Cancelled", "Draft"].includes(row.status));
      return [["Invoices", posted.length], ["Invoiced", sum(posted, "net_amount")],
        ["Collected", sum(posted, "paid_amount")], ["Outstanding", sum(posted, "outstanding")]];
    },
  },
  "sales-returns": {
    extraFields: ["replacement_sale"],
    endpoint: ENDPOINTS.SALES_RETURNS, filename: "sales-returns", action: "Return items",
    subtitle: "Review customer returns, credits against invoices and recorded refunds.",
    columns: { date: "Return date", return_no: "Return", sales_no: "Invoice", branch_name: "Branch",
      lines: "Items and batches", placement: "Return location", total_amount: "Value", replacement_invoice: "Replacement invoice", exchange_credit: "Exchange credit", refund_amount: "Refund", remarks: "Details", status: "Status" },
    currency: ["total_amount", "exchange_credit", "refund_amount"],
    rows: records => records.map(row => ({ ...row, lines: lines(row), placement: returnLocations(row) || "—", status: display(row.status) })),
    stats(records) {
      const posted = records.filter(row => row.status === "Completed");
      return [["Returns", records.length], ["Completed", posted.length], ["Return value", sum(posted, "total_amount")],
        ["Refunds", sum(posted, "refund_amount")]];
    },
  },
  receipts: {
    endpoint: ENDPOINTS.RECEIPTS, filename: "receipts", action: "Record receipt",
    subtitle: "Record payments against customer invoices. Each receipt shows the balance at the time of collection.",
    paymentMethods, dateLabel: "Receipt date",
    extraFields: ["date", "methods", "sale_id", "branch", "created_at"],
    columns: { receivedAt: "Receipt date", receipt_no: "Receipt", reference_no: "Customer bill", customer_name: "Customer",
      branch_name: "Branch", method: "Method", paid_amount: "Received", due_amount: "Balance after", status: "Status" },
    currency: ["paid_amount", "due_amount"],
    rows: records => records.map(row => {
      return { ...row, receivedAt: row.created_at ? invoiceDateTime(row) : day(row.date) || "—",
        ...paymentFields([row.payment_method]), status: display(row.status) };
    }),
    stats: rows => [["Receipts", rows.length], ["Received", sum(rows, "paid_amount")],
      ["Customers", new Set(rows.map(row => row.customer_name)).size], ["Partial receipts", rows.filter(row => row.status === "Partial").length]],
  },
};

export function checkoutMobile(search = "") {
  const digits = search.replace(/[\s()-]/g, "");
  return /^[0-9]{10}$/.test(digits) ? digits : "";
}

export function customerMatches(customers, branch, query) {
  const term = query.trim().toLowerCase();
  const digits = term.replace(/\D/g, "");
  return customers.filter(row => {
    if (row.branch && String(row.branch) !== branch) return false;
    const name = row.name.toLowerCase();
    const mobile = String(row.mobile || "").replace(/\D/g, "");
    return name.includes(term) || (digits && mobile.includes(digits)) ||
      (name + " · " + row.mobile).toLowerCase() === term;
  });
}

export function stockByProduct(batches, branch, today) {
  const products = new Map();
  const eligible = batches.filter(row => String(row.branch) === branch && row.available_qty > 0
    && !row.is_expired && row.expiry_date >= today && row.product_active !== false);
  eligible.sort((a, b) => a.expiry_date.localeCompare(b.expiry_date) || Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id);
  for (const batch of eligible) {
    const key = String(batch.product) + (batch.loose_sale_allowed ? ":piece" : "");
    const unit = batch.loose_sale_allowed ? "piece" : "pack";
    if (!products.has(key)) products.set(key, {
      id: key,
      name: batch.product_name + " · " + unit,
      prescriptionRequired: batch.prescription_required === true,
      available: 0,
      batches: [],
    });
    const product = products.get(key);
    product.available += batch.available_qty;
    product.batches.push(batch);
  }
  for (const product of products.values()) {
    const first = product.batches[0];
    if (!first.loose_sale_allowed) continue;
    product.name = first.product_name + " · loose";
    const size = first.units_per_pack;
    if (!(size > 1) || product.batches.some(batch => batch.units_per_pack !== size)) continue;
    product.stripSize = size;
    product.fullStrips = 0;
    // FEFO must never combine partial batches to make a whole strip.
    for (const batch of product.batches) {
      product.fullStrips += Math.floor(batch.available_qty / size);
      if (batch.available_qty % size) break;
    }
  }
  return products;
}

export function quantityLimit(product, line) {
  return line?.sellAs === "strip" ? product.fullStrips || 0 : product.available;
}

export function picksFor(batch, quantity) {
  if (!batch.pick_locations) return undefined;
  const picks = [];
  for (const { code, qty } of batch.pick_locations) {
    const units = Math.min(quantity, qty);
    picks.push({ code, qty: units });
    quantity -= units;
    if (!quantity) break;
  }
  return picks;
}

export function allocateLine(line, products) {
  const product = products.get(line.product);
  const quantity = Number(line.qty);
  const multiplier = line.sellAs === "strip" ? product?.stripSize : 1;
  const qty = quantity * multiplier;
  let remaining = qty;
  const parts = [];
  let paise = 0;
  if (product && Number.isInteger(quantity) && quantity > 0 && quantity <= quantityLimit(product, line) && qty > 0) {
    for (const batch of product.batches) {
      const units = Math.min(remaining, batch.available_qty);
      parts.push({ batch, units });
      paise += Math.round(Number(batch.sale_price) * 100) * units;
      remaining -= units;
      if (!remaining) break;
    }
  }
  return { product, parts, paise, qty };
}

export function checkoutTotal(allocations, discount) {
  return (allocations.reduce((sum, line) => sum + line.paise, 0) - Math.round(Number(discount) * 100)) / 100;
}

export function checkoutItems(allocations) {
  return allocations.map(({ product, qty, parts }) => ({
    product: String(product.id).split(":")[0], qty, loose_sale_allowed: Boolean(product.batches[0].loose_sale_allowed),
    expected: parts.map(({ batch, units }) => ({
      batch: batch.id, qty: units, sale_price: batch.sale_price,
      ...(batch.pick_locations && { picks: picksFor(batch, units) }),
    })),
  }));
}

export function remainingInvoices(sales, returns) {
  const returned = new Map();
  for (const record of returns.filter(row => row.status === "COMPLETED")) {
    for (const line of record.items) {
      const key = record.sales + "/" + line.batch;
      returned.set(key, (returned.get(key) || 0) + line.qty);
    }
  }
  return sales.filter(row => row.status === "COMPLETED").map(row => ({
    ...row, items: row.items.map(line => ({
      ...line, remaining: line.qty - (returned.get(row.id + "/" + line.batch) || 0),
    })).filter(line => line.remaining > 0),
  })).filter(row => row.items.length);
}

export function productMatches(choices, lines, query) {
  const term = query.trim().toLowerCase();
  const selected = new Map(lines.map(line => [line.product, line]));
  return choices.filter(row => Number(selected.get(row.id)?.qty || 0) < quantityLimit(row, selected.get(row.id))
    && row.name.toLowerCase().includes(term));
}

export function addProduct(lines, product) {
  const existing = lines.find(line => line.product === product.id);
  if (!existing) return [{ product: product.id, qty: "1" }, ...lines];
  const qty = Number(existing.qty) + 1;
  if (qty > quantityLimit(product, existing)) return lines;
  return [{ ...existing, qty: String(qty) }, ...lines.filter(line => line !== existing)];
}

const invoiceClock = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true,
});

export function invoiceDateTime(invoice) {
  const timestamp = Date.parse(invoice.created_at);
  return Number.isFinite(timestamp) ? invoiceClock.format(timestamp) : "Date and time unavailable";
}

export function previousTotal(rows) {
  return rows.reduce((sum, row) => sum + Math.round(Number(row.outstanding) * 100), 0) / 100;
}

export function estimatedProfit(allocations, total) {
  if (!allocations.length || !Number.isFinite(total) || total < 0) return null;
  let cost = 0;
  for (const allocation of allocations) {
    if (!allocation.parts.length) return null;
    for (const { batch, units } of allocation.parts) {
      if (batch.purchase_price == null || !Number.isFinite(Number(batch.purchase_price))) return null;
      cost += Math.round(Number(batch.purchase_price) * 100) * units;
    }
  }
  return (Math.round(total * 100) - cost) / 100;
}

// Allocate the invoice discount proportionally so profitable items cannot hide a loss.
export function belowCost(allocations, total) {
  const subtotal = allocations.reduce((sum, row) => sum + row.paise, 0);
  const paid = Math.round(total * 100);
  return allocations.filter(row => row.parts.some(({ batch }) => {
    const price = Math.round(Number(batch.sale_price) * 100);
    const cost = Math.round(Number(batch.purchase_price) * 100);
    return subtotal ? price * paid < cost * subtotal : price < cost;
  })).map(row => row.product.name);
}

export function remainingStock(batches, pending) {
  const reserved = new Map();
  for (const bill of pending) {
    for (const item of bill.items) {
      for (const part of item.expected) {
        reserved.set(part.batch, (reserved.get(part.batch) || 0) + part.qty);
      }
    }
  }
  return batches.map(batch => ({
    ...batch, available_qty: batch.available_qty - (reserved.get(batch.id) || 0),
  }));
}
