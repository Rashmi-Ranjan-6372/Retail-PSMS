import test from "node:test";
import assert from "node:assert/strict";
import { batchRows, defaults, movementError, nextCode, placementOptions } from "./rackData.js";

const batch = { id: 10, branch: 1, product: 7, quantity: 20, available_qty: 12 };
const allocation = { batch: 10, location: 1, location_code: "R01", branch: 1, quantity: 8 };
const [stock] = batchRows([batch], [allocation], 1);
const data = {
  locations: [1, 2, 3].map(id => ({ id, is_active: id !== 3 })),
  preferences: [{ product: 7, location: 2 }], settings: defaults,
};

test("batch stock includes reserved physical units and isolates branches", () => {
  const items = batchRows([batch, { ...batch, branch: 2 }], [allocation, { ...allocation, branch: 2 }], 1);
  assert.equal(items.length, 1);
  assert.equal(items[0].remaining, 12);
  assert.equal(items[0].unit, "packs");
  assert.equal(items[0].locations, "R01");
});

test("suggestions respect settings and exclude inactive and source locations", () => {
  const options = placementOptions(stock, data, 1);
  assert.equal(options.limit, 8);
  assert.deepEqual(options.destinations, [data.locations[1]]);
  assert.equal(options.suggestion.id, 2);
  assert.equal(placementOptions(stock, data, 2).suggestion, undefined);
  const settings = { ...defaults, suggest_preferred_location: false };
  assert.equal(placementOptions(stock, { ...data, settings }, null).suggestion, undefined);
});

test("split restrictions permit complete transfers, releases and topping up", () => {
  const settings = { allow_split_allocations: false };
  assert.ok(movementError(stock, settings, 1, 2, 3, 8));
  assert.equal(movementError(stock, settings, 1, 2, 8, 8), "");
  assert.equal(movementError(stock, settings, 1, null, 3, 8), "");
  assert.equal(movementError(stock, settings, null, 1, 5, 12), "");
  for (const qty of [0, -2, 0.5, 9]) assert.ok(movementError(stock, defaults, 1, 2, qty, 8));
});

test("overallocated stock can be released but cannot be moved to another location", () => {
  const [row] = batchRows([{ ...batch, quantity: 5 }], [allocation], 1);
  assert.deepEqual(placementOptions(row, data, 1).destinations, []);
  assert.ok(movementError(row, defaults, 1, null, 2, 8));
  assert.equal(movementError(row, defaults, 1, null, 3, 8), "");
});

test("new codes use R, S and B prefixes and skip existing sibling codes", () => {
  const locations = [{ code: "R01", parent: null, is_active: false }, { code: "S01", parent: 3 }];
  assert.equal(nextCode([], "rack", null), "R-1");
  assert.equal(nextCode(locations, "rack", null), "R-2");
  assert.equal(nextCode([{ code: "R-10" }, { code: "R-9" }], "rack", null), "R-11");
  assert.equal(nextCode(locations, "shelf", 3), "S02");
  assert.equal(nextCode(locations, "shelf", 4), "S01");
  assert.equal(nextCode(locations, "bin", 8), "B01");
});
