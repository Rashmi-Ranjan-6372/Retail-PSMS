import assert from "node:assert/strict";
import test from "node:test";
import { restoreReportFilters } from "./reporting.js";

const now = new Date(2026, 0, 2, 12);

test("saved date presets follow the application date and preserve other filters", () => {
  const saved = { from: "2025-09-01", to: "2025-09-01", range: "Today", branch: "3" };
  assert.deepEqual(restoreReportFilters(saved, now), {
    ...saved, from: "2026-01-02", to: "2026-01-02",
  });
  assert.deepEqual(restoreReportFilters({ ...saved, range: "Last 7 days" }, now), {
    ...saved, range: "Last 7 days", from: "2025-12-27", to: "2026-01-02",
  });
});

test("explicit dates remain fixed when restored", () => {
  const saved = { range: "Custom dates", from: "2025-08-01", to: "2025-08-30" };
  assert.deepEqual(restoreReportFilters(saved, now), saved);
});
