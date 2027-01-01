import assert from "node:assert/strict";
import test from "node:test";
import { labelCode, readCode } from "./qr.js";

test("location labels contain stable identifiers and no inventory details", () => {
  const value = labelCode({ id: 7, branch: 3, name: "Cold", stock: 24 });
  assert.equal(value, "RACK:3:7");
  assert.deepEqual(readCode(value + "\r\n", "3"), { location: 7 });
  assert.throws(() => readCode(value, 4), /branch/);
  for (const bad of ["RACK:3:0", "RACK:3:7/a", "PAIR:3:a", "https://example.com/"]) {
    assert.throws(() => readCode(bad, 3));
  }
});

test("pairing codes are separate from rack labels", () => {
  const session = "eae95703-9a0d-4d9f-8c09-d64924b64fc9";
  assert.deepEqual(readCode("PAIR:3:" + session, 3), { session });
});
