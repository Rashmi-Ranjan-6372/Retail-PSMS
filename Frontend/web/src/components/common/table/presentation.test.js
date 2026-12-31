import test from "node:test";
import assert from "node:assert/strict";
import { alignment, groupColumns, tableDate } from "./presentation.js";

test("grouped fields retain their original sort keys and respect visibility and order", () => {
  const product = { accessor: "product" };
  const batch = { accessor: "batch_no", secondaryOf: "product" };
  const units = { accessor: "quantity" };
  assert.deepEqual(groupColumns([product, batch, units]), [[product, batch], [units]]);
  assert.deepEqual(groupColumns([batch]), [[batch]]);
  assert.deepEqual(groupColumns([product, units, batch]), [[product], [units], [batch]]);
});

test("numeric and status alignment respect explicit overrides", () => {
  assert.equal(alignment({ accessor: "reserved_qty" }), "right");
  assert.equal(alignment({ accessor: "status" }), "center");
  assert.equal(alignment({ accessor: "amount", align: "left" }), "left");
});

test("calendar dates preserve their day and timestamps keep their time", () => {
  assert.equal(tableDate("2027-01-13"), "13 Jan 2027");
  assert.equal(tableDate("2027-01-13T14:00:00Z"), "2027-01-13T14:00:00Z");
});
