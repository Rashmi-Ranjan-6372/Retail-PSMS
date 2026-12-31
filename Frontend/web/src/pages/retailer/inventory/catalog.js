import { ENDPOINTS } from "../../../api/endpoints.js";
import { daysToExpiry, localDay } from "../../../utils/reporting.js";
import { day, label, money } from "../../shared/reports/metrics.js";

const batchFields = { product_name: "Product", batch_no: "Batch", branch_name: "Branch" };
const totals = { quantity: "Total units", available_qty: "Available", reserved_qty: "Reserved" };
const fields = { date: "Recorded", ...batchFields };
const display = value => label(value?.toLowerCase());
const sum = (rows, key) => rows.reduce((n, row) => n + row[key], 0);
const value = (rows, key) => money(rows.reduce((n, row) => n + Math.round(row[key] * 100), 0) / 100);

const stockKey = row => [row.branch, row.product, Boolean(row.loose_sale_allowed)].join("/");
const expired = (row, today) => row.is_expired || row.expiry_date < today;

// Match Quick Reorder's product minimum across unexpired batches of the same unit.
function availability(units, minimum) {
  if (!units) return "Out of stock";
  return units <= (minimum ?? 10) ? "Low stock" : "Available";
}

function batches(rows, today) {
  const balances = new Map();
  for (const row of rows) {
    if (expired(row, today)) continue;
    const key = stockKey(row);
    balances.set(key, (balances.get(key) || 0) + row.available_qty);
  }
  return rows.map(row => ({
    ...row,
    stock_unit: row.loose_sale_allowed ? "Piece (" + row.units_per_pack + " per pack)" : "Pack",
    date: row.expiry_date,
    days: daysToExpiry(row.expiry_date, today),
    status: expired(row, today) ? "Expired" : !row.available_qty ? "Out of stock"
      : availability(balances.get(stockKey(row)), row.minimum_stock),
  }));
}

function overview(rows, today) {
  const groups = new Map();
  for (const row of rows) {
    const key = stockKey(row);
    if (!groups.has(key)) groups.set(key, {
      branch: row.branch, product: row.product, product_name: row.product_name, branch_name: row.branch_name, stock_unit: row.loose_sale_allowed ? "Piece" : "Pack",
      minimum: row.minimum_stock, quantity: 0, batchNumbers: [], available_qty: 0, expired: 0, reserved_qty: 0,
    });
    const group = groups.get(key);
    group.batchNumbers.push(row.batch_no || "—");
    group.reserved_qty += row.reserved_qty;
    group.quantity += row.quantity ?? row.available_qty + row.reserved_qty;
    if (expired(row, today)) group.expired += row.available_qty;
    else group.available_qty += row.available_qty;
  }
  return Array.from(groups.values(), row => ({
    ...row, batches: row.batchNumbers.length, batch_no: row.batchNumbers.join(", "),
    status: availability(row.available_qty, row.minimum),
  }));
}

export const inventory = {
  "stock-overview": {
    endpoint: ENDPOINTS.STOCK_BATCHES,
    subtitle: "Stock by product and branch. Available units exclude expired batches.",
    columns: { product_name: "Product", batch_no: "Batch number", branch_name: "Branch", stock_unit: "Unit", batches: "Batches",
      available_qty: "Available", reserved_qty: "Reserved", expired: "Expired units", status: "Availability" },
    extraFields: ["branch", "product", "quantity"],
    numericColumns: ["batches", "available_qty", "reserved_qty", "expired"],
    rows: overview,
    stats: rows => [["Product and branch pairs", rows.length], ["Batches", sum(rows, "batches")],
      ["Available", sum(rows, "available_qty")], ["Expired units", sum(rows, "expired")]],
  },
  "stock-batches": {
    endpoint: ENDPOINTS.STOCK_BATCHES, action: "Add batch",
    subtitle: "Review batch balances, expiry dates and prices. Expired units remain here until recorded as a loss.",
    columns: {
      ...batchFields, supplier_name: "Supplier", date: "Expiry date",
      stock_unit: "Unit", ...totals, status: "Availability",
      purchase_price: "Buy price", sale_price: "Sale price", mrp: "MRP",
    },
    currency: ["purchase_price", "sale_price", "mrp"],
    extraFields: ["days"],
    rows: batches,
    stats: rows => [["Batches", rows.length], ["Total units", sum(rows, "quantity")],
      ["Available (unexpired)", sum(rows.filter(row => row.status !== "Expired"), "available_qty")],
      ["Reserved", sum(rows, "reserved_qty")]],
  },
  "stock-transactions": {
    endpoint: ENDPOINTS.STOCK_TRANSACTIONS,
    subtitle: "Review transaction numbers, references and posted amounts.",
    columns: { date: "Recorded", transaction_no: "Transaction", branch_name: "Branch", type: "Type",
      reference_no: "Reference", status: "Status", total_amount: "Amount", remarks: "Remarks" },
    currency: ["total_amount"],
    rows: rows => rows.map(row => ({ ...row, type: display(row.transaction_type), status: display(row.status) })),
    stats: rows => [["Transactions", rows.length], ["Posted", rows.filter(row => row.status === "Posted").length],
      ["Posted amount", value(rows.filter(row => row.status === "Posted"), "total_amount")]],
  },
  "stock-adjustments": {
    endpoint: ENDPOINTS.STOCK_ADJUSTMENTS, action: "Adjust stock",
    subtitle: "Correct a batch balance and record the reason for the change.",
    columns: { ...fields, status: "Direction", adjustment_qty: "Units", reason: "Reason", total_value: "Value" },
    currency: ["total_value"],
    rows: rows => rows.map(row => ({ ...row, status: row.adjustment_type === "IN" ? "Stock in" : "Stock out" })),
    stats: rows => [["Adjustments", rows.length], ...["Stock in", "Stock out"].map(status =>
      [status, sum(rows.filter(r => r.status === status), "adjustment_qty")])],
  },
  "stock-transfers": {
    endpoint: ENDPOINTS.STOCK_TRANSFERS, action: "Transfer stock",
    subtitle: "Move available units between branches and review completed transfers.",
    columns: { date: "Recorded", transfer_no: "Transfer", product_name: "Product", batch_no: "Batch",
      from_name: "From", to_name: "To", quantity: "Units", total_cost: "Cost", status: "Status" },
    currency: ["total_cost"],
    rows: rows => rows.map(row => ({ ...row, status: display(row.status) })),
    stats: rows => {
      const received = rows.filter(row => row.status === "Received");
      return [["Transfers", rows.length], ["Received", received.length], ["Units moved", sum(received, "quantity")],
        ["Received cost", value(received, "total_cost")]];
    },
  },
  "expiry-damages": {
    endpoint: ENDPOINTS.EXPIRY_DAMAGES, action: "Record damage",
    subtitle: "Record damage to unexpired stock and review the cost.",
    columns: { ...fields, supplier_name: "Supplier", status: "Reason", quantity: "Units",
      total_loss: "Loss", recorded_by: "Recorded by", remarks: "Remarks" },
    currency: ["total_loss"],
    rows: rows => rows.filter(row => row.issue_type === "DAMAGE").map(row => ({
      ...row, status: "Damaged", recorded_by: row.recorded_by || "Not recorded",
    })),
    stats: rows => [["Records", rows.length], ["Units removed", sum(rows, "quantity")], ["Total loss", value(rows, "total_loss")]],
  },
};

export function inventoryRows(report, data, today = localDay(Date.now())) {
  return report.rows(data, today).map(row => Object.fromEntries([...Object.keys(report.columns), ...(report.extraFields || [])].map(key => {
    if (key === "date") return [key, row.date ?? day(row.created_at)];
    return [key, report.currency?.includes(key) ? Number(row[key]) : row[key]];
  })));
}
