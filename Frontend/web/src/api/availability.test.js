import assert from "node:assert/strict";
import test from "node:test";
import axios from "axios";
import { checkAvailability, getStatus, reportFailure } from "./availability.js";

test("ordinary errors stay local and simultaneous gateway errors share one health check", async t => {
  const probe = t.mock.method(axios, "get", async () => ({ data: { status: "ok" } }));
  for (const status of [400, 401, 403, 404, 429]) reportFailure({ response: { status } });
  assert.equal(probe.mock.callCount(), 0);
  reportFailure({ response: { status: 502 } });
  reportFailure({ response: { status: 500 } });
  assert.equal(await checkAvailability(), null);
  assert.equal(probe.mock.callCount(), 1);
});

test("retry only checks health and clears the outage after recovery", async t => {
  const probe = t.mock.method(axios, "get", async () => { throw new Error("unreachable"); });
  reportFailure({ code: "ERR_NETWORK" });
  assert.equal(await checkAvailability(), "server-down");
  reportFailure({ response: { status: 503, data: { code: "maintenance" } } });
  assert.equal(getStatus(), "maintenance");
  probe.mock.mockImplementation(async () => ({ data: { status: "ok" } }));
  assert.equal(await checkAvailability(), null);
  for (const call of probe.mock.calls) assert.ok(call.arguments[0].endsWith("/health/"));
});
