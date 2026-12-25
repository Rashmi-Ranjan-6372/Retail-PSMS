import test from "node:test";
import assert from "node:assert/strict";
import { completeCollection } from "./collection.js";

test("legacy collections preserve the first page, filters and full list", async () => {
  const client = {
    async get(url, { params }) {
      assert.equal(url, "/records/");
      assert.equal(params.branch, 7);
      return { data: { page: params.page, data: [params.page] } };
    },
  };
  const response = {
    config: { method: "get", url: "/records/", params: { branch: 7 } },
    data: { auto_paginated: true, pages: 3, page_size: 1, count: 3, data: [1] },
  };
  const result = await completeCollection(client, response);
  assert.deepEqual(result.data, { count: 3, data: [1, 2, 3] });
});

test("explicit pages never trigger another request", async () => {
  const response = { data: { page: 1, pages: 3, data: [1] } };
  assert.equal(await completeCollection({}, response), response);
});
