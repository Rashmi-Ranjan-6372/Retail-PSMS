import test from "node:test";
import assert from "node:assert/strict";
import { receiptPlan } from "./storage.js";

const data = {
  settings: { enabled: true, allow_split_allocations: true, suggest_preferred_location: true },
  locations: [1,2,3,4,5].map(id => ({
    id, storage: id === 4 ? "cold" : "room", is_active: true, capacity: 10,
    capacity_unit: id === 5 ? "pieces" : "packs", quarantine: id === 3 ? "damaged" : "",
  })),
  allocations: [{ location: 1, quantity: 5, product: 7, batch_no: "A" }],
  preferences: [{ product: 7, location: 2 }],
};

test("plans across lines respect capacity and free packs", () => {
  const lines = [
    { product: "7", batch_no: "B", qty: 8, free_qty: 2 },
    { product: "7", batch_no: "A", qty: 4 },
    { product: "7", qty: 2 },
  ];
  const [preferred, same, full] = receiptPlan(data, lines);
  assert.equal(preferred.selected.id, 2);
  assert.equal(same.selected.id, 1);
  assert.equal(full.options.length, 0);
});

test("storage, unit, quarantine and manual overrides constrain suggestions", () => {
  const [cold, loose, manual, skipped] = receiptPlan(data, [
    { storage: "cold", product: 1, qty: 3 },
    { loose_sale_allowed: "true", units_per_pack: 5, qty: 1, free_qty: 1, product: 7 },
    { product: 7, qty: 2, location: 1 },
    { product: 7, qty: 1, location: null },
  ]);
  assert.equal(cold.selected.id, 4);
  assert.equal(loose.selected.id, 5);
  assert.equal(loose.quantity, 10);
  assert.equal(manual.selected.id, 1);
  assert.equal(skipped.selected, undefined);
  assert.ok(!manual.options.some(loc => loc.quarantine));
  assert.deepEqual(receiptPlan(null, []), []);
});

test("maintenance overrides preferred locations", () => {
  const locations = data.locations.map(loc => ({ ...loc, receiving_blocked: loc.id === 2 }));
  const [plan] = receiptPlan({ ...data, locations }, [{ product: 7, qty: 2 }]);
  assert.equal(plan.selected.id, 1);
  assert.ok(!plan.options.some(loc => loc.id === 2));
});
