import assert from "node:assert/strict";
import test from "node:test";
import { addProduct, allocateLine, checkoutItems, checkoutTotal, customerMatches, invoiceDateTime, previousTotal, productMatches, remainingInvoices, salesPages, stockByProduct } from "./catalog.js";
import { inventoryRows } from "../inventory/catalog.js";
import { money } from "../../shared/reports/metrics.js";

test("FIFO splits quantities by receipt date and uses the price of each batch", () => {
  const row = { product: 9, branch: 2, available_qty: 3, sale_price: "6.10",
    expiry_date: "2027-04-01", created_at: "2026-10-01T01:00:00Z" };
  const products = stockByProduct([
    { ...row, id: 1, created_at: "2026-11-01T01:00:00Z", expiry_date: "2026-12-31", sale_price: "2.35" },
    { ...row, id: 2 }, { ...row, id: 3, branch: 3 },
    { ...row, id: 4, expiry_date: "2026-01-01" }, { ...row, id: 5, product_active: false },
  ], "2", "2026-12-16");
  assert.equal(products.get("9").available, 6);
  const allocations = [allocateLine({ product: "9", qty: "5" }, products)];
  assert.equal(checkoutTotal(allocations, "1.25"), 21.75);
  assert.deepEqual(checkoutItems(allocations)[0].expected, [
    { batch: 2, qty: 3, sale_price: "6.10" }, { batch: 1, qty: 2, sale_price: "2.35" },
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
