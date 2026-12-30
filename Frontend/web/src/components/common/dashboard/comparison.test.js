import assert from "node:assert/strict";
import test from "node:test";
import { dailyChange } from "./comparison.js";

test("percentage compares completed days only", () => {
  const change = (a, b) => dailyChange([{ value: a }, { value: b }, { value: 999 }]).percent;
  assert.equal(change(40, 50), 25);
  assert.equal(change(50, 40), -20);
  assert.equal(change(50, 0), -100);
  assert.equal(change(0, 50), null);
  assert.equal(change(0, 0), 0);
  assert.equal(dailyChange([]), null);
});
