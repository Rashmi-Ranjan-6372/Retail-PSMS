import test from "node:test";
import assert from "node:assert/strict";
import { assignedQuantity, locateStock, matchesStatus, matchesLocation, monitorLocations } from "./monitoring.js";

const locations = [
  { id: 1, kind: "rack", full_code: "R-1" },
  { id: 2, kind: "shelf", parent: 1, full_code: "R-1-S01" },
  { id: 3, kind: "bin", parent: 2, full_code: "R-1-S01-B01" },
  { id: 4, kind: "bin", parent: 2, full_code: "R-1-S01-B02" },
  { id: 5, kind: "rack", full_code: "R-2", is_active: false },
].map(item => ({ is_active: true, ...item }));
function monitor(overrides = {}) {
  const batch = {
    id: 7, product_name: "Cotton", batch_no: "LOT-4", quantity: 10,
    remaining: 0, reserved_qty: 0, expiry_date: "2027-03-01",
    placements: [{ location: 3, quantity: 10, location_code: locations[2].full_code }],
    ...overrides,
  };
  return monitorLocations({ locations, batches: [batch] }, "2027-01-01");
}

test("bin stock rolls up to active shelves and racks", () => {
  const nodes = monitor();
  assert.deepEqual(nodes.map(node => node.state), ["occupied", "occupied", "occupied", "empty"]);
  assert.ok(matchesLocation(nodes[0], "lot-4"));
  assert.ok(matchesLocation(nodes[0], "b02"));
  assert.ok(matchesLocation(nodes[1], "cotton"));
  assert.ok(!matchesLocation(nodes[3], "cotton"));
});

test("split reservations only mark locations that must contain reserved stock", () => {
  const nodes = monitor({ reserved_qty: 3, placements: [
    { location: 3, quantity: 5 }, { location: 4, quantity: 5 },
  ] });
  assert.deepEqual(nodes.map(node => node.state), ["reserved", "reserved", "occupied", "occupied"]);
  assert.equal(nodes[0].batches.size, 1);
  assert.equal(nodes[0].batches.get(7).qty, 10);
  assert.equal(monitor({ reserved_qty: 2, remaining: 2, placements: [{ location: 1, quantity: 8 }] })[0].state, "occupied");
});

test("expiry and discrepancies take precedence over reserved stock", () => {
  assert.equal(monitor({ expiry_date: "2027-01-31" })[0].state, "soon");
  assert.equal(monitor({ expiry_date: "2027-01-01" })[0].state, "soon");
  const expired = monitor({ expiry_date: "2026-12-31", reserved_qty: 2 });
  assert.equal(expired[0].state, "expired");
  assert.equal(expired[0].hasReservation, true);
  assert.equal(monitor({ remaining: -1 })[0].state, "review");
});

test("occupied counts include concurrent alerts and quantities preserve units", () => {
  const batches = ["packs", "pieces"].map((unit, id) => ({
    id, unit, expiry_date: id ? "2026-12-31" : "2027-01-11",
    placements: [{ location: 3, quantity: id + 1 }],
  }));
  const [rack, , , empty] = monitorLocations({ locations, batches }, "2027-01-01");
  assert.ok(["occupied", "expired", "soon"].every(key => matchesStatus(rack, key)));
  assert.equal(assignedQuantity(rack), "1 pack · 2 pieces");
  assert.equal(matchesStatus(empty, "occupied"), false);
  assert.equal(assignedQuantity(empty), "Empty");
});

test("locator returns exact split positions once, respecting the selected level", () => {
  const nodes = monitor({ placements: [{location: 3, quantity: 6}, {location: 4, quantity: 4}] });
  assert.deepEqual(locateStock(nodes, "cotton", new Set([1])).map(hit => hit.node.id), [3, 4]);
  assert.deepEqual(locateStock(nodes, "lot-4", new Set([4])).map(hit => hit.placement.quantity), [4]);
  assert.equal(locateStock(nodes, "").length, 0);
});
