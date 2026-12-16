import test from "node:test";
import assert from "node:assert/strict";
import { purchaseTotal, purchases } from "./catalog.js";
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
