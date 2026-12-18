import test from "node:test";
import assert from "node:assert/strict";
import { allocateLine, checkoutItems, stockByProduct } from "./catalog.js";
import { catalogMatches, medicineRow, reviewGroups, reviewPrescription, stockIssue } from "./prescription.js";

const catalog = [{ id: 1, name: "Sample Alpha 500mg" }, { id: 2, name: "Sample Beta 10mg" }];
const batch = { id: 9, product: 1, product_name: catalog[0].name, branch: 1, available_qty: 4,
  expiry_date: "2028-01-01", sale_price: "12.00" };
const stock = stockByProduct([batch, { ...batch, product: 2, branch: 2 },
  { ...batch, product: 2, expiry_date: "2025-01-01" }], "1", "2026-12-18");

test("only exact medicine and strength matches with eligible branch stock can enter checkout", () => {
  const [ok, missing, unknown] = reviewPrescription(
    "1. Sample Alpha 500 mg Qty 4\nSample Beta 10mg Qty 2\nSample Alpha 50mg", catalog, stock, []);
  assert.equal(ok.selected, false);
  assert.equal(stockIssue(ok, stock), "");
  assert.match(missing.issue, /Not available/);
  assert.match(unknown.issue, /No exact match/);
  const [item] = checkoutItems([allocateLine(ok, stock)]);
  assert.equal(item.qty, 4);
  assert.equal(item.expected[0].batch, 9);
});

test("missing, excessive, repeated and ambiguous items need manual review", () => {
  const name = catalog[0].name;
  const [first, duplicate] = reviewPrescription(name + "\n" + name, catalog, stock, []);
  assert.match(stockIssue(first, stock), /quantity/);
  assert.match(stockIssue({ ...first, qty: "5" }, stock), /Insufficient/);
  assert.match(duplicate.issue, /Repeated/);
  assert.match(reviewPrescription(name, catalog, stock, [{ product: "1:piece" }])[0].issue, /already/);
  assert.match(reviewPrescription(name, [...catalog, { name, id: 3 }], stock, [])[0].issue, /Multiple/);
  assert.match(reviewPrescription(name + " 1-0-1", catalog, stock, [])[0].issue, /No exact/);
});

test("ambiguous sale units require an explicit selection", () => {
  const products = stockByProduct([batch, { ...batch, id: 10, loose_sale_allowed: true }], "1", "2026-12-18");
  const [row] = reviewPrescription("Sample Alpha 500mg Qty 1", catalog, products, []);
  assert.match(stockIssue(row, products), /unit/);
  assert.equal(stockIssue({ ...row, product: "1:piece" }, products), "");
});

test("handwriting scans require manual quantities and never match unclear lines", () => {
  const [first, unclear] = reviewPrescription(
    "Sample Alpha 500mg Qty 3\n[Unclear handwriting — verify manually]", catalog, stock, [], true);
  assert.equal(first.qty, "");
  assert.equal(first.selected, false);
  assert.match(stockIssue(first, stock), /quantity/);
  assert.match(unclear.issue, /Verify/);
});

test("letterheads, contact lines and unreadable OCR never become unavailable medicines", () => {
  const noise = ["SAMPLE HOSPITAL", "TRANSFORMING LIVES", "Tel: 000000", "1. ???", "Tab ???"].join("\n");
  const rows = reviewPrescription(noise, catalog, stock, []);
  assert.deepEqual(reviewGroups(rows, stock), { unavailable: [], unresolved: [], unmatched: 5 });
  const [match] = catalogMatches("alpha", catalog, rows, []);
  const manual = medicineRow(match, stock);
  assert.equal(manual.selected, false);
  assert.equal(manual.qty, "");
  assert.equal(catalogMatches("alpha", catalog, [manual], []).length, 0);
  const missing = medicineRow(catalog[1], stock);
  const short = { ...manual, qty: "5" };
  assert.deepEqual(reviewGroups([...rows, missing, short], stock).unavailable, [missing, short]);
});

test("an unmatched handwriting candidate stays visible for verification", () => {
  const rows = reviewPrescription("Unlisted 50mg", catalog, stock, [], true);
  assert.deepEqual(reviewGroups(rows, stock).unresolved, rows);
  assert.equal(reviewGroups(rows, stock).unavailable.length, 0);
});
