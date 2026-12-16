import { count, day, label } from "../../../shared/reports/metrics.js";

export default {
  filename: "subscriptions",
  subtitle: "Filter subscriptions by start date and review their current status and expiry.",
  sources: ["subscriptions"],
  columns: { retailer: "Retailer", plan: "Plan", cycle: "Billing cycle", date: "Start date", expiry: "Expiry", status: "Status" },
  rows: ({ subscriptions }) => subscriptions.map(s => ({
    retailer: s.retailer_name, plan: s.plan_name, cycle: label(s.billing_cycle),
    date: day(s.start_date), expiry: day(s.expiry_date), status: label(s.status),
  })),
  stats: rows => [["Subscriptions", rows.length], ...["Active", "Expired", "Suspended"].map(s => [s, count(rows, s)])],
};
