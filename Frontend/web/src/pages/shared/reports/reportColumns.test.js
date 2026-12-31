import assert from "node:assert/strict";
import test from "node:test";
import { reportColumns } from "./reportColumns.js";
import { groupColumns } from "../../../components/common/table/presentation.js";
import { purchases } from "../../retailer/purchases/catalog.js";
import { salesPages } from "../../retailer/sales/catalog.js";
import { reports } from "../../retailer/reports/catalog.js";
import { inventory } from "../../retailer/inventory/catalog.js";

test("every source field remains available exactly once", () => {
  for (const catalog of [purchases, salesPages, reports, inventory]) {
    for (const { columns } of Object.values(catalog)) {
      const fields = reportColumns(columns);
      assert.deepEqual(fields.map(field => field.accessor).sort(), Object.keys(columns).sort());
      assert.deepEqual(groupColumns(fields).flat(), fields);
    }
  }
});

test("keep expense actions, notes and balances while pairing references", () => {
  const columns = { title: "Expense", remaining_amount: "Balance", expense_number: "Reference", notes: "Notes", actions: "Actions" };
  const groups = groupColumns(reportColumns(columns));
  assert.deepEqual(groups.map(group => group.map(field => field.accessor)),
    [["title", "expense_number"], ["remaining_amount"], ["notes"], ["actions"]]);
});

test("receipts keep both their bill and their customer details", () => {
  const groups = groupColumns(reportColumns(salesPages.receipts.columns));
  assert.deepEqual(groups.filter(group => group.length > 1).map(group => group.map(field => field.accessor)),
    [["receipt_no", "reference_no"], ["customer_name", "branch_name"]]);
});
