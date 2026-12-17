import { ENDPOINTS } from "../../../api/endpoints.js";
import { day, label, money } from "../../shared/reports/metrics.js";

const batch = { product: "Product", batch_no: "Batch", branch: "Branch", available_qty: "Available" };
const balances = { paid_amount: "Paid", due_amount: "Due" };
const transaction = { date: "Created", transaction_no: "Transaction" };
const quantity = ["available_qty", "quantity", "reserved_qty", "qty"];

const definitions = {
  sales: {
    endpoint: ENDPOINTS.REPORT_SALES,
    subtitle: "Review invoices, payments and outstanding balances.",
    columns: {
      date: "Invoice date", invoice_no: "Invoice", customer: "Customer", branch: "Branch",
      status: "Payment status", total_amount: "Gross", discount: "Discount", net_amount: "Net sales", ...balances
    },
    statusField: "payment_status",
    currency: ["total_amount", "discount", "net_amount", "paid_amount", "due_amount"],
    totals: ["net_amount", "paid_amount", "due_amount"],
  },
  purchases: {
    endpoint: ENDPOINTS.REPORT_PURCHASE,
    subtitle: "Review purchase transactions by supplier, branch and status.",
    columns: { ...transaction, supplier: "Supplier", branch: "Branch", status: "Status", total_amount: "Purchases" },
    currency: ["total_amount"],
  },
  stock: {
    endpoint: ENDPOINTS.REPORT_STOCK,
    subtitle: "Check batch quantities, prices and expiry dates.",
    columns: { ...batch, quantity: "Quantity", reserved_qty: "Reserved", purchase_price: "Buy price", sale_price: "Sale price", date: "Expiry date" },
    dateField: "expiry_date", currency: ["purchase_price", "sale_price"],
    totals: ["quantity", "available_qty", "reserved_qty"],
  },
  "profit-loss": {
    endpoint: ENDPOINTS.REPORT_PROFIT_LOSS, overall: true,
    subtitle: "All-time totals. Net profit deducts approved operating expenses from gross profit after returns. Missing costs or restricted access can leave profit unavailable.",
    columns: { sales: "Sales", purchase: "Purchases", gross_profit: "Gross profit", expenses: "Expenses", profit: "Net profit" },
    currency: ["sales", "purchase", "gross_profit", "expenses", "profit"],
  },
  expiry: {
    endpoint: ENDPOINTS.REPORT_EXPIRY,
    subtitle: "Review expired batches and remaining quantities.",
    columns: { ...batch, date: "Expiry date" }, dateField: "expiry_date", totals: ["available_qty"],
  },
  "low-stock": {
    endpoint: ENDPOINTS.REPORT_LOW_STOCK,
    subtitle: "Batches with a positive quantity at or below the low-stock threshold.",
    columns: batch, totals: ["available_qty"],
  },
  "customer-ledger": {
    endpoint: ENDPOINTS.REPORT_CUSTOMER_LEDGER, entity: "customer",
    subtitle: "Select a customer to review invoices and balances.",
    columns: { date: "Invoice date", customer: "Customer", invoice_no: "Invoice", total_amount: "Gross", ...balances },
    currency: ["total_amount", "paid_amount", "due_amount"],
  },
  "supplier-ledger": {
    endpoint: ENDPOINTS.REPORT_SUPPLIER_LEDGER, entity: "supplier",
    subtitle: "Select a supplier to review transactions.",
    columns: { ...transaction, supplier: "Supplier", total_amount: "Transaction amount" },
    currency: ["total_amount"],
  },
  "product-ledger": {
    endpoint: ENDPOINTS.REPORT_PRODUCT_LEDGER, entity: "product",
    subtitle: "Select a product to review stock movements.",
    columns: { ...transaction, product: "Product", status: "Transaction type", qty: "Quantity", total_amount: "Transaction amount" },
    statusField: "transaction_type", currency: ["total_amount"], totals: ["qty", "total_amount"],
  },
  expenses: {
    endpoint: ENDPOINTS.EXPENSES,
    subtitle: "Totals include approved, partially paid and paid expenses. Filter by expense date or branch.",
    columns: {
      date: "Expense date", expense_number: "Expense", title: "Title", category_name: "Category",
      branch_name: "Branch", status: "Status", net_payable_amount: "Payable", paid_amount: "Paid", remaining_amount: "Remaining"
    },
    dateField: "expense_date", currency: ["net_payable_amount", "paid_amount", "remaining_amount"],
  },
};

export function reportRows(report, payload) {
  const rows = report.overall ? [payload?.overall] : payload?.data ?? payload;
  if (!Array.isArray(rows) || payload.next || rows.some(row => !row)) throw new Error("Invalid report data");
  const fields = Object.keys(report.columns);
  if (report.filename === "expenses") fields.push("branch");
  return rows.map(row => Object.fromEntries(fields.map(key => {
    let value = row[key];
    if (key === "date") value = day(row[report.dateField ?? "created_at"]);
    if (key === "status") value = label(row[report.statusField ?? "status"]?.toLowerCase());
    if (value != null && (quantity.includes(key) || report.currency?.includes(key))) value = Number(value);
    return [key, value];
  })));
}

export function reportStats(report, rows) {
  if (report.filename === "expenses") rows = rows.filter(row => ["Approved", "Paid", "Partially Paid"].includes(row.status));
  const stats = report.overall ? [] : [[report.filename === "expenses" ? "Posted expenses" : "Records", rows.length]];
  for (const key of report.totals ?? report.currency) {
    const monetary = report.currency?.includes(key);
    const scale = monetary ? 100 : 1;
    const total = rows.reduce((sum, row) => sum + Math.round(row[key] * scale), 0) / scale;
    const missing = report.overall && rows[0]?.[key] == null;
    stats.push([report.columns[key], missing ? "Unavailable" : monetary ? money(total) : total]);
  }
  return stats;
}

export const reports = Object.fromEntries(Object.entries(definitions).map(([filename, report]) =>
  [filename, { ...report, filename, stats: rows => reportStats({ ...report, filename }, rows) }]
));
