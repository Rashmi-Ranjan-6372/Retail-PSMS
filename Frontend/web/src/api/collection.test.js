import test from "node:test";
import assert from "node:assert/strict";
import { readCollection, readPages } from "./collection.js";

test("report rows retain their filters across nested pages", async () => {
  const signal = new AbortController().signal;
  const client = {
    async get(url, options) {
      const { page, branch } = options.params;
      assert.equal(url, "/report/");
      assert.equal(branch, 7);
      assert.equal(options.signal, signal);
      return { data: { pages: 2, data: { summary: {}, data: [page] } } };
    },
  };
  assert.deepEqual(await readCollection(client, "/report/", signal, { branch: 7 }), [1, 2]);
});

test("empty results preserve branch limits", async () => {
  const client = { get: async () => ({ data: { data: [], pages: 1, max_branches: 3 } }) };
  const { records, metadata } = await readPages(client, "/branches/");
  assert.deepEqual(records, []);
  assert.equal(metadata.max_branches, 3);
});

test("reject empty intermediate pages instead of looping", async () => {
  const client = { get: async () => ({ data: { data: [], pages: 2 } }) };
  await assert.rejects(readCollection(client, "/sales/"), /Invalid list response/);
});
