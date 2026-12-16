import test from "node:test";
import assert from "node:assert/strict";
import { transitionModal } from "./useRetailerModal.js";

const closed = { phase: "closed", action: null, retailer: null };
const retailer = { id: 42 };

for (const action of ["create", "edit", "import", "deactivate", "reactivate"]) {
  test(`${action} blocks conflicting actions and allows retry after failure`, () => {
    const target = ["create", "import"].includes(action) ? null : retailer;
    const ready = transitionModal(closed, { type: "open", action, retailer: target });
    assert.deepEqual(ready, { phase: "ready", action, retailer: target });
    assert.equal(transitionModal(ready, { type: "open", action: "create" }), ready);
    assert.deepEqual(transitionModal(ready, { type: "cancel" }), closed);

    const saving = transitionModal(ready, { type: "submit" });
    assert.equal(saving.phase, "saving");
    for (const type of ["cancel", "submit", "open"]) {
      assert.equal(transitionModal(saving, { type, action: "import" }), saving);
    }

    const failed = transitionModal(saving, { type: "failure" });
    assert.deepEqual(failed, { ...ready, phase: "error" });
    assert.deepEqual(transitionModal(failed, { type: "cancel" }), closed);
    const retry = transitionModal(failed, { type: "submit" });
    assert.deepEqual(retry, saving);
    assert.deepEqual(transitionModal(retry, { type: "success" }), closed);
  });
}

test("rejects unknown actions and missing retailer selections", () => {
  for (const action of ["edit", "deactivate", "reactivate", "unknown"]) {
    assert.equal(transitionModal(closed, { type: "open", action }), closed);
  }
  assert.equal(transitionModal(closed, { type: "submit" }), closed);
});
