import test from "node:test";
import assert from "node:assert/strict";
import { inventory, inventoryRows } from "./catalog.js";
import { allRecords, loadInventory } from "./inventoryApi.js";

const batch = {
  branch: 1, product: 3, product_name: "Example", branch_name: "Main",
  expiry_date: "2026-12-16", available_qty: 5, reserved_qty: 1,
};

test("overview separates branches and excludes expired units from availability", () => {
  const rows = inventoryRows(inventory["stock-overview"], [
    { ...batch, batch_no: "A01" }, { ...batch, batch_no: "B02", expiry_date: "2026-12-15" },
    { ...batch, branch: 2, branch_name: "Second", available_qty: 0 },
  ], "2026-12-16");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].batches, 2);
  assert.equal(rows[0].batch_no, "A01, B02");
  assert.equal(rows[1].batch_no, "—");
  assert.equal(rows[0].available_qty, 5);
  assert.equal(rows[0].expired, 5);
  assert.equal(rows[1].status, "Out of stock");
});

test("inventory includes every page from the selected endpoint", async () => {
  const client = {
    async get(url, { params }) {
      assert.equal(url, "/inventory/stock-batches/");
      return { data: { results: [{ id: params.page }], next: params.page < 3 ? "next" : null } };
    },
  };
  const rows = await allRecords("/inventory/stock-batches/", undefined, client);
  assert.deepEqual(rows.map(row => row.id), [1, 2, 3]);
});

test("pending and cancelled transfers are excluded from moved quantities", () => {
  const report = inventory["stock-transfers"];
  const rows = inventoryRows(report, ["PENDING", "RECEIVED", "CANCELLED"].map(status =>
    ({ ...batch, status, total_cost: "10.00", quantity: 2 })));
  assert.equal(report.stats(rows)[2][1], 2);
});

test("a one-branch plan keeps batches writable while blocking transfers", async () => {
  const access = { plan: "Trial", max_branches: 1, write_error: null, transfer_error: "One branch" };
  const client = { get: async url => ({ data: url.endsWith("/access/") ? access : [] }) };
  const transfers = await loadInventory(inventory["stock-transfers"], undefined, client);
  assert.equal(transfers.actionDisabled, true);
  assert.equal(transfers.notice, "One branch");
  const batches = await loadInventory(inventory["stock-batches"], undefined, client);
  assert.equal(batches.actionDisabled, false);
});

test("unverified subscription keeps history visible and prevents writes", async () => {
  const client = { get: async url => {
    if (url.endsWith("/access/")) throw new Error("Offline");
    return { data: [batch] };
  } };
  const result = await loadInventory(inventory["stock-batches"], undefined, client);
  assert.equal(result.rows.length, 1);
  assert.equal(result.actionDisabled, true);
});

test("sales lists follow custom page counts for totals and exports", async () => {
  const client = {
    async get(url, { params }) {
      return { data: { data: [{ id: params.page }], page: params.page, pages: 2, count: 2 } };
    },
  };
  assert.deepEqual(await allRecords("/sales/", undefined, client), [{ id: 1 }, { id: 2 }]);
});

test("Damaged Stock excludes expiry losses from its rows and totals", () => {
  const report = inventory["expiry-damages"];
  const rows = inventoryRows(report, [
    { issue_type: "DAMAGE", quantity: 2, total_loss: "10.00" },
    { issue_type: "EXPIRY", quantity: 3, total_loss: "15.00" },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "Damaged");
  assert.equal(rows[0].total_loss, 10);
  assert.equal(report.stats(rows)[1][1], 2);
});

test("stock thresholds combine eligible batches by product, branch and unit", () => {
  const today = "2026-12-16";
  const rows = [
    { ...batch, minimum_stock: 9 }, { ...batch, minimum_stock: 9 },
    { ...batch, loose_sale_allowed: true }, { ...batch, branch: 2, minimum_stock: 0 },
    { ...batch, expiry_date: "2026-12-15", loose_sale_allowed: true, available_qty: 100 },
    { ...batch, branch: 3, available_qty: 0 },
  ];
  const batches = inventoryRows(inventory["stock-batches"], rows, today);
  assert.deepEqual(batches.map(row => row.status),
    ["Available", "Available", "Low stock", "Available", "Expired", "Out of stock"]);
  const overview = inventoryRows(inventory["stock-overview"], rows, today);
  assert.deepEqual(overview.map(row => row.status), ["Available", "Low stock", "Available", "Out of stock"]);
  assert.equal(overview[1].available_qty, 5);
  assert.equal(overview[1].quantity, 107);
});

test("expiry dates include today, cross the year boundary and count leap days", () => {
  const rows = inventoryRows(inventory["stock-batches"],
    ["2026-12-31", "2027-01-01", "2027-01-30", "2027-01-31"].map(expiry_date =>
      ({ ...batch, expiry_date })), "2026-12-31");
  assert.deepEqual(rows.map(row => row.days), [0, 1, 30, 31]);
  assert.equal(inventoryRows(inventory["stock-batches"], [{ ...batch, expiry_date: "2028-03-01" }], "2028-02-28")[0].days, 2);
});
