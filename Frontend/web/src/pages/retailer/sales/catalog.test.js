import assert from "node:assert/strict";
import test from "node:test";
import { belowCost, remainingStock, estimatedProfit, addProduct, allocateLine, checkoutMobile, checkoutItems, checkoutTotal, customerMatches, invoiceDateTime, previousTotal, productMatches, remainingInvoices, salesPages, stockByProduct } from "./catalog.js";
import { inventoryRows } from "../inventory/catalog.js";
import { filterRows, money } from "../../shared/reports/metrics.js";

test("FEFO splits quantities by expiry date and uses the price of each batch", () => {
  const row = { product: 9, branch: 2, available_qty: 3, sale_price: "6.10",
    expiry_date: "2027-04-01", created_at: "2026-10-01T01:00:00Z" };
  const products = stockByProduct([
    { ...row, id: 1, created_at: "2026-11-01T01:00:00Z", expiry_date: "2026-12-31", sale_price: "2.35" },
    { ...row, id: 2 }, { ...row, id: 3, branch: 3 },
    { ...row, id: 4, expiry_date: "2026-01-01" }, { ...row, id: 5, product_active: false },
  ], "2", "2026-12-16");
  assert.equal(products.get("9").available, 6);
  const allocations = [allocateLine({ product: "9", qty: "5" }, products)];
  assert.equal(checkoutTotal(allocations, "1.25"), 18);
  assert.deepEqual(checkoutItems(allocations)[0].expected, [
    { batch: 1, qty: 3, sale_price: "2.35" }, { batch: 2, qty: 2, sale_price: "6.10" },
  ]);
  assert.equal(allocateLine({ product: "9", qty: "7" }, products).parts.length, 0);
});

test("customer search matches names and formatted phone numbers within the branch", () => {
  const person = { branch: 2, name: "Alex Example", mobile: "98765 43210" };
  const customers = [person, { ...person, branch: 3 }];
  for (const term of ["exAMP", "765-43", "3210"]) {
    assert.deepEqual(customerMatches(customers, "2", term), [person]);
  }
  assert.deepEqual(customerMatches(customers, "2", "missing"), []);
});

test("only completed returns for the same invoice and batch reduce returnable units", () => {
  const sale = { id: 4, status: "COMPLETED", items: [{ batch: 1, qty: 4 }, { batch: 2, qty: 2 }] };
  const record = { sales: 4, status: "COMPLETED", items: [{ batch: 1, qty: 3 }, { batch: 2, qty: 2 }] };
  const [invoice] = remainingInvoices([sale], [record, { ...record, sales: 5 }, { ...record, status: "DRAFT" }]);
  assert.equal(invoice.items.length, 1);
  assert.equal(invoice.items[0].remaining, 1);
});

test("invoice summaries use the outstanding balance after return credits", () => {
  const page = salesPages["sales-list"];
  const rows = inventoryRows(page, [{
    status: "COMPLETED", items: [], net_amount: "20", paid_amount: "5", due_amount: "15",
    outstanding: "7", balance_status: "PARTIAL", discount: "0",
  }]);
  assert.equal(page.stats(rows)[3][1], money(7));
});

test("repeat selections increment one line and stop at available stock", () => {
  const item = { id: "1", name: "Vitamin C", available: 2 };
  const choices = [item, { id: "2", name: "Calcium", available: 5 }];
  const lines = addProduct([], item);
  assert.deepEqual(productMatches(choices, lines, " TAMin "), [item]);
  const full = addProduct(lines, item);
  assert.deepEqual(full, [{ product: "1", qty: "2" }]);
  assert.deepEqual(productMatches(choices, full, "vit"), []);
  assert.deepEqual(addProduct(full, item), full);
});

test("return picker shows the original invoice timestamp in local time", () => {
  const value = invoiceDateTime({ created_at: new Date(2026, 11, 16, 15, 42).toISOString() });
  assert.match(value, /16 Dec 2026.*03:42.*pm/i);
  assert.equal(invoiceDateTime({}), "Date and time unavailable");
});

test("previous dues sum in paise separately from this invoice", () => {
  assert.equal(previousTotal([{ outstanding: "5.10" }, { outstanding: "2.20" }]), 7.30);
  assert.equal(previousTotal([]), 0);
  const dues = [{ invoice_no: "INV-1", outstanding: "7.30", created_at: "2026-12-12T01:00:00Z" }];
  const [row] = inventoryRows(salesPages["sales-list"], [{ items: [], previous_dues: dues, status: "COMPLETED",
    balance_status: "PAID", net_amount: "20", paid_amount: "20", outstanding: "0", discount: "0" }]);
  assert.deepEqual(row.previous_dues, dues);
  assert.equal(row.net_amount, 20);
  assert.equal(row.outstanding, 0);
});

test("checkout keeps loose pieces separate from sealed packs", () => {
  const batch = { product: 9, branch: 2, available_qty: 3, expiry_date: "2028-04-01", sale_price: "5.00" };
  const products = stockByProduct([{ ...batch, id: 1 }, { ...batch, id: 2, loose_sale_allowed: true }], "2", "2026-12-16");
  assert.equal(products.get("9").available, 3);
  const [item] = checkoutItems([allocateLine({ product: "9:piece", qty: "2" }, products)]);
  assert.equal(item.product, "9");
  assert.equal(item.loose_sale_allowed, true);
  assert.equal(item.expected[0].batch, 2);
});

test("prescription reminders follow the selected medicine for both packs and pieces", () => {
  const batch = { product: 9, branch: 2, available_qty: 3, expiry_date: "2027-04-01", prescription_required: true };
  const products = stockByProduct([
    { ...batch, id: 1 },
    { ...batch, id: 2, loose_sale_allowed: true },
    { ...batch, id: 3, product: 10, prescription_required: false },
  ], "2", "2026-12-16");
  assert.equal(products.get("9").prescriptionRequired, true);
  assert.equal(products.get("9:piece").prescriptionRequired, true);
  assert.equal(products.get("10").prescriptionRequired, false);
});

test("three tablets cost ₹30 and a full strip submits ten individual units", () => {
  const batch = { id: 1, product: 9, branch: 2, available_qty: 10, expiry_date: "2029-01-01",
    sale_price: "10.00", loose_sale_allowed: true, units_per_pack: 10 };
  const products = stockByProduct([batch], "2", "2026-12-17");
  const tablets = allocateLine({ product: "9:piece", qty: "3" }, products);
  assert.equal(tablets.paise, 3000);
  assert.equal(tablets.product.available - tablets.qty, 7);
  const line = { product: "9:piece", qty: "1", sellAs: "strip" };
  const strip = allocateLine(line, products);
  assert.equal(strip.paise, 10000);
  assert.equal(checkoutItems([strip])[0].qty, 10);
  assert.equal(checkoutItems([strip])[0].expected[0].qty, 10);
  assert.equal(allocateLine({ ...line, qty: "0.5" }, products).parts.length, 0);
  assert.deepEqual(addProduct([line], strip.product), [line]);
  assert.deepEqual(productMatches([strip.product], [line], ""), []);
  const partial = stockByProduct([{ ...batch, available_qty: 7 }, { ...batch, id: 2 }], "2", "2026-12-17");
  assert.equal(allocateLine(line, partial).parts.length, 0);
  const mixed = stockByProduct([batch, { ...batch, id: 2, units_per_pack: 5 }], "2", "2026-12-17");
  assert.equal(allocateLine(line, mixed).parts.length, 0);
});

test("checkout accepts a full mobile number and keeps searches and walk-ins separate", () => {
  assert.equal(checkoutMobile("98765 43210"), "9876543210");
  assert.equal(checkoutMobile("98765"), "");
  assert.equal(checkoutMobile("Riya 9876543210"), "");
  assert.equal(checkoutMobile(), "");
});

test("receipt table shows local collection time alongside the filterable date", () => {
  const receipt = { payment_method: "CASH", status: "PAID" };
  const [row, missing] = inventoryRows(salesPages.receipts, [
    { ...receipt, created_at: new Date(2026, 11, 16, 0, 5).toISOString() }, receipt,
  ]);
  assert.equal(row.date, "2026-12-16");
  assert.equal(row.created_at, new Date(2026, 11, 16, 0, 5).toISOString());
  assert.match(row.receivedAt, /16 Dec 2026.*12:05\s*am/i);
  assert.equal(missing.receivedAt, "—");
});

test("sales and receipts point to the same customer bill with separate timestamps", () => {
  const created_at = new Date(2026, 11, 16, 15, 42).toISOString();
  const [sale] = inventoryRows(salesPages["sales-list"], [
    { id: 45, invoice_no: "INV-45", created_at, items: [] },
  ]);
  const [receipt] = inventoryRows(salesPages.receipts, [
    { sale_id: 45, reference_no: "INV-45", payment_method: "CASH", created_at: new Date(2026, 11, 17, 10, 0).toISOString() },
  ]);
  assert.equal(receipt.sale_id, sale.id);
  assert.equal(receipt.reference_no, sale.invoice_no);
  assert.match(sale.issuedAt, /16 Dec 2026.*03:42.*pm/i);
  assert.equal(sale.date, "2026-12-16");
  assert.equal(sale.created_at, created_at);
  assert.equal(receipt.date, "2026-12-17");
});

test("payment method filters match split bills and individual receipts with date filters", () => {
  const created_at = new Date(2026, 11, 16, 11).toISOString();
  const sales = inventoryRows(salesPages["sales-list"], [
    { created_at, items: [], payment_methods: ["CASH", "UPI"] },
    { created_at, items: [], payment_methods: [] },
  ]);
  const receipts = inventoryRows(salesPages.receipts, [
    { created_at, payment_method: "BANK_TRANSFER" }, { created_at, payment_method: "CASH" },
  ]);
  const match = (rows, paymentMethod, from) => filterRows(rows, { query: "", paymentMethod, from });
  assert.equal(match(sales, "Cash").length, 1);
  assert.equal(match(sales, "UPI").length, 1);
  assert.equal(match(sales, "").length, 2);
  assert.equal(match(sales, "Bank Transfer").length, 0);
  assert.deepEqual(match(receipts, "Bank Transfer"), [receipts[0]]);
  assert.equal(match(receipts, "Cash", "2026-12-17").length, 0);
});

test("expired and flagged batches cannot fill a sale or increase available quantity", () => {
  const batch = { product: 9, branch: 2, available_qty: 3, sale_price: "6.10", expiry_date: "2026-12-23" };
  const batches = [
    { ...batch, id: 1, expiry_date: "2026-12-22" },
    { ...batch, id: 2, is_expired: true, expiry_date: "2027-01-01" },
    { ...batch, id: 3 },
  ];
  const today = stockByProduct(batches, "2", "2026-12-23");
  assert.deepEqual(today.get("9").batches.map(row => row.id), [3]);
  assert.equal(allocateLine({ product: "9", qty: "4" }, today).parts.length, 0);
  const tomorrow = stockByProduct(batches, "2", "2026-12-24");
  assert.equal(tomorrow.size, 0);
  assert.equal(allocateLine({ product: "9", qty: "1" }, tomorrow).parts.length, 0);
});

test("profit preview uses all allocated batches and requires a known cost", () => {
  const parts = [{ batch: { purchase_price: "1.10" }, units: 3 }, { batch: { purchase_price: "1.50" }, units: 2 }];
  assert.equal(estimatedProfit([{ parts }], 8.2), 1.9);
  assert.equal(estimatedProfit([{ parts }], 6), -0.3);
  assert.equal(estimatedProfit([{ parts: [] }], 8), null);
  assert.equal(estimatedProfit([{ parts: [{ batch: {}, units: 1 }] }], 8), null);
});

test("exchange credit is not counted as newly collected money", () => {
  const page = salesPages["sales-list"];
  const rows = inventoryRows(page, [{
    status: "COMPLETED", items: [], net_amount: "12", paid_amount: "12", collected_amount: "1",
    outstanding: "0", balance_status: "PAID", discount: "0", payment_methods: ["EXCHANGE", "CASH"],
  }]);
  assert.equal(rows[0].method, "Exchange credit, Cash");
  assert.equal(page.stats(rows)[2][1], money(1));
});

test("sales returns show original locations, relocation and unassigned quantities", () => {
  const [row] = salesPages["sales-returns"].rows([{ items: [], status: "COMPLETED", rack_placements: [
    { original_code: "R-1", destination_code: "R-1", quantity: 2, restocked: true },
    { original_code: "R-2", destination_code: "R-3", quantity: 1, restocked: true },
    { original_code: "R-4", destination_code: "", quantity: 1, restocked: true },
    { original_code: "R-5", destination_code: "", quantity: 3, restocked: false },
  ] }]);
  assert.equal(row.placement, "2 · Back to R-1 | 1 · R-2 → R-3 | 1 · R-4 → Unassigned | 3 · R-5 → Not restocked");
});

test("checkout picks follow FEFO, split locations and unassigned stock", () => {
  const base = { product: 1, product_name: "Test", branch: 2, available_qty: 4, sale_price: "8.00" };
  const products = stockByProduct([
    { ...base, id: 1, expiry_date: "2028-02-01", pick_locations: [{ code: "R-3", qty: 4 }] },
    { ...base, id: 2, expiry_date: "2028-01-01", pick_locations: [
      { code: "R-1", qty: 2 }, { code: "R-2", qty: 1 }, { code: null, qty: 1 },
    ] },
  ], "2", "2027-01-01");
  const [item] = checkoutItems([allocateLine({ product: "1", qty: "6" }, products)]);
  assert.deepEqual(item.expected.map(part => part.picks), [
    [{ code: "R-1", qty: 2 }, { code: "R-2", qty: 1 }, { code: null, qty: 1 }],
    [{ code: "R-3", qty: 2 }],
  ]);
});

test("discount warns on an individual loss even with profitable items", () => {
  const rows = [9, 1].map(cost => ({ product: { name: String(cost) }, paise: 1000,
    parts: [{ batch: { sale_price: 10, purchase_price: cost }, units: 1 }] }));
  assert.deepEqual(belowCost(rows, 18), []);
  assert.deepEqual(belowCost(rows, 17), ["9"]);
});

test("pending sales reserve only their selected batches", () => {
  const batches = [{ id: 1, available_qty: 5 }, { id: 2, available_qty: 3 }];
  const bill = { items: [{ expected: [{ batch: 1, qty: 2 }] }] };
  assert.deepEqual(remainingStock(batches, [bill, bill]).map(row => row.available_qty), [1, 3]);
  assert.equal(batches[0].available_qty, 5);
});
