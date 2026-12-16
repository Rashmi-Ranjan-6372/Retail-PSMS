import { ENDPOINTS } from "../../../api/endpoints.js";
import { day, label, money } from "../../shared/reports/metrics.js";

const common = { branch_name: "Branch", supplier_name: "Supplier" };
const total = (rows, key) => money(rows.reduce((sum, row) => sum + Math.round(row[key] * 100), 0) / 100);
const status = value => label(value?.toLowerCase());

function rows(records) {
  return records.map(row => ({
    ...row, status: status(row.status),
    history: row.transactions?.map(entry => [
      day(entry.transaction_date), entry.transaction_no, entry.transaction_type === "REVERSAL" ? "Reversal" : "",
      entry.payment_method.replaceAll("_", " "), money(entry.amount), entry.reference_no,
    ].filter(Boolean).join(" · ")).join(", ") || "—",
    lines: row.items?.map(item => {
      const extra = item.free_qty ? " + " + item.free_qty + " free" : "";
      return [item.product_name, item.batch_no, item.qty + extra + " × " + money(item.purchase_price ?? item.unit_price)].join(" · ");
    }).join(", "),
    units: row.items?.reduce((sum, item) => sum + item.qty + item.free_qty, 0),
  }));
}

export const purchases = {
  "purchases-list": {
    endpoint: ENDPOINTS.PURCHASES, filename: "purchases", action: "Add purchase",
    subtitle: "Receive stock from suppliers and review invoice totals.",
    columns: { date: "Date", transaction_no: "Purchase", reference_no: "Invoice", ...common,
      lines: "Items and batches", units: "Units", total_amount: "Amount", status: "Status" },
    currency: ["total_amount"], rows,
    stats(records) {
      const posted = records.filter(row => row.status === "Posted");
      return [["Purchases", records.length], ["Posted", posted.length],
        ["Units received", posted.reduce((n, row) => n + row.units, 0)], ["Posted amount", total(posted, "total_amount")]];
    },
  },
  "purchase-returns": {
    endpoint: ENDPOINTS.PURCHASE_RETURNS, filename: "purchase-returns", action: "Return stock",
    subtitle: "Review returns to suppliers. Return values are tracked separately from bill payments.",
    columns: { date: "Date", return_no: "Return", ...common, lines: "Items and batches",
      units: "Units", total_amount: "Value", status: "Status", remarks: "Reason" },
    currency: ["total_amount"], rows,
    stats(records) {
      const completed = records.filter(row => row.status === "Completed");
      return [["Returns", records.length], ["Completed", completed.length],
        ["Units returned", completed.reduce((n, row) => n + row.units, 0)], ["Return value", total(completed, "total_amount")]];
    },
  },
  "purchase-payments": {
    endpoint: ENDPOINTS.PAYMENTS, filename: "purchase-payments", action: "Record payment",
    subtitle: "Track supplier bills, payments and outstanding balances.",
    columns: { date: "Bill date", payment_no: "Bill", reference_no: "Reference", ...common, amount: "Bill amount",
      paid_amount: "Paid", due_amount: "Due", status: "Status", history: "Payment history" },
    currency: ["amount", "paid_amount", "due_amount"], rows,
    stats: records => [["Bills", records.length], ["Billed", total(records, "amount")],
      ["Paid", total(records, "paid_amount")], ["Due", total(records, "due_amount")]],
  },
};

export function purchaseTotal(items) {
  return items.reduce((sum, item) => sum + Math.round(Number(item.purchase_price || 0) * 100) * Number(item.qty), 0) / 100;
}
