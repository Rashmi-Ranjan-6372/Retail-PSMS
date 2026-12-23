import { dateRange } from "../../../utils/reporting.js";
import assert from "node:assert/strict";
import test from "node:test";
import { filterRows, money } from "../../shared/reports/metrics.js";
import { reports, reportRows } from "./catalog.js";

test("sales totals follow the selected payment status and dates", () => {
  const sale = { created_at: "2026-01-02", payment_status: "PAID", net_amount: "12.30", paid_amount: "12.30", due_amount: "0" };
  const rows = reportRows(reports.sales, { data: [sale, sale, { ...sale, payment_status: "UNPAID" }] });
  const matches = filterRows(rows, { query: "", status: "Paid", from: "2026-01-02", to: "2026-01-02" });
  assert.deepEqual(reports.sales.stats(matches), [
    ["Records", 2], ["Net sales", money(24.60)], ["Paid", money(24.60)], ["Due", money(0)],
  ]);
});

test("profit remains unavailable when the API supplies no calculation", () => {
  const report = reports["profit-loss"];
  const rows = reportRows(report, { overall: { sales: "100", purchase: "75", profit: null } });
  assert.equal(rows[0].profit, null);
  assert.deepEqual(report.stats(rows).at(-1), ["Net profit", "Unavailable"]);
});

test("list reports preserve product movements and numeric quantities", () => {
  const report = reports["product-ledger"];
  const [row] = reportRows(report, [{ transaction_type: "SALES_RETURN", qty: "3", total_amount: "9.00" }]);
  assert.equal(row.status, "Sales Return");
  assert.equal(row.qty, 3);
  assert.equal(row.total_amount, 9);
});

test("expense filters span calendar months and exclude cancelled costs from totals", () => {
  const report = reports.expenses;
  const cost = { branch: 1, expense_date: "2026-02-25", status: "approved", net_payable_amount: "25", paid_amount: "0", remaining_amount: "25" };
  const rows = reportRows(report, [cost, { ...cost, status: "cancelled" }, { ...cost, branch: 2 }]);
  const period = dateRange("Last month", new Date(2026, 2, 31));
  assert.deepEqual(period, { from: "2026-02-01", to: "2026-02-28" });
  const matches = filterRows(rows, { ...period, branch: "1", query: "" });
  assert.equal(matches.length, 2);
  assert.deepEqual(report.stats(matches)[1], ["Payable", money(25)]);
});

test("expiry report separates remaining batch value from recorded losses", () => {
  const report = reports.expiry;
  const rows = reportRows(report, [
    { product: "Hand Wash", supplier: "Supplier A", expiry_date: "2026-12-11", available_qty: "5.000",
      purchase_price: "95.00", stock_value: "475.00", recorded_loss: "190.00", status: "Expired" },
    { product: "Soft Toothbrush", supplier: "Supplier B", expiry_date: "2026-12-13", available_qty: "6.000",
      purchase_price: "32.00", stock_value: "192.00", recorded_loss: "64.00", status: "Expired" },
  ]);
  assert.deepEqual(report.stats(rows), [
    ["Expired Batches", 2], ["Expired Units", 11],
    ["Expired Stock Value", money(667)], ["Recorded Loss", money(254)],
  ]);
  assert.equal(report.statusColors[rows[0].status], "danger");
  assert.equal(Object.keys(report.columns).length, 9);
  const matches = filterRows(rows, { query: "supplier b", from: "2026-12-12" });
  assert.deepEqual(report.stats(matches).map(([, value]) => value), [1, 6, money(192), money(64)]);
  assert.deepEqual(report.stats([]).map(([, value]) => value), [0, 0, money(0), money(0)]);
});

test("sales payment colors follow status regardless of row order", () => {
  const report = reports.sales;
  const rows = reportRows(report, ["UNPAID", "PAID", "PARTIAL"].map(payment_status => ({ payment_status })));
  assert.deepEqual(rows.map(row => report.statusColors[row.status]), ["danger", "success", "warning"]);
});
