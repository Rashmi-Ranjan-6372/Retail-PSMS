import assert from "node:assert/strict";
import test from "node:test";
import axios from "axios";
import api from "./api.js";
import { ENDPOINTS } from "./endpoints.js";

function session(t, accessToken) {
  const values = new Map(Object.entries({ accessToken, refreshToken: "original" }));
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
  const original = api.defaults.adapter;
  t.after(() => {
    delete globalThis.localStorage;
    api.defaults.adapter = original;
  });
  return values;
}

test("concurrent calls refresh once before expiry", async t => {
  session(t, "header." + btoa(JSON.stringify({ exp: Date.now() / 1000 + 10 })) + ".signature");
  const refresh = t.mock.method(axios, "post", async () => ({
    data: { access: "fresh", refresh: "rotated" },
  }));
  api.defaults.adapter = async config => {
    assert.equal(config.headers.Authorization, "Bearer fresh");
    return { status: 200, config };
  };
  await Promise.all([api.get("/one"), api.get("/two")]);
  assert.equal(refresh.mock.callCount(), 1);
});

test("logout retries with the rotated refresh token", async t => {
  session(t, "old");
  t.mock.method(axios, "post", async () => ({ data: { access: "new", refresh: "second" } }));
  const seen = [];
  api.defaults.adapter = async config => {
    seen.push([config.headers.Authorization, JSON.parse(config.data).refresh]);
    if (seen.length === 1) throw { config, response: { status: 401 } };
    return { status: 200, config };
  };
  await api.post(ENDPOINTS.LOGOUT);
  assert.deepEqual(seen, [["Bearer old", "original"], ["Bearer new", "second"]]);
});

test("temporary refresh failure preserves session", async t => {
  const values = session(t, "old");
  t.mock.method(axios, "post", async () => { throw new Error("offline"); });
  api.defaults.adapter = async config => { throw { config, response: { status: 401 } }; };
  await assert.rejects(api.get("/private"), /offline/);
  assert.equal(values.get("refreshToken"), "original");
});
