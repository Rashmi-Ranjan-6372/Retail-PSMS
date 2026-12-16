import { count, day, label, money } from "../../../shared/reports/metrics.js";

export default {
  filename: "revenue-payments",
  subtitle: "Revenue includes successful subscription payments only. Filter by payment date.",
  sources: ["payments"],
  columns: { retailer: "Retailer", plan: "Plan", date: "Payment date", amount: "Amount (INR)", status: "Status" },
  rows: ({ payments }) => payments.map(p => ({
    retailer: p.retailer_name, plan: p.plan_name, date: day(p.payment_date),
    amount: Number(p.amount), status: label(p.payment_status),
  })),
  stats(rows) {
    const paise = rows.reduce((sum, row) => row.status === "Success" ? sum + Math.round(row.amount * 100) : sum, 0);
    return [["Revenue", money(paise / 100)], ["Successful", count(rows, "Success")],
      ["Pending", count(rows, "Pending")], ["Failed", count(rows, "Failed")]];
  },
};
