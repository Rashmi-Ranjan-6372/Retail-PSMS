import assert from "node:assert/strict";
import test from "node:test";
import { removalPreview } from "./expiry.js";

const batch = { quantity: 10, unit_cost: "6.10" };

test("partial disposal uses the batch cost", () => {
  assert.deepEqual(removalPreview(batch, "3", "0"), { cost: 18.3, loss: 18.3 });
});

test("supplier credit reduces loss without rounding errors", () => {
  assert.deepEqual(removalPreview(batch, "3", "18.29"), { cost: 18.3, loss: 0.01 });
  assert.equal(removalPreview(batch, "10", "61.00").loss, 0);
});

test("invalid quantities or supplier credits cannot be confirmed", () => {
  for (const units of ["", "0", "-1", "0.5", "11"]) {
    assert.equal(removalPreview(batch, units, "0"), null);
  }
  for (const credit of ["", "-1", "1.005", "6.11"]) {
    assert.equal(removalPreview(batch, "1", credit), null);
  }
});
