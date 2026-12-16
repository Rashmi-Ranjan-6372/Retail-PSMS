import { count, day, statusOf, unique } from "../../shared/reports/metrics.js";

export default {
  filename: "retailers",
  subtitle: "Review retailer registrations, account status and subscription plans.",
  sources: ["retailers"],
  columns: { retailer: "Retailer", owner: "Owner", plan: "Plan", status: "Status", date: "Registered" },
  rows: ({ retailers }) => retailers.map(r => ({
    retailer: r.name, owner: r.owner_name, plan: r.subscription_plan, status: statusOf(r), date: day(r.created_at),
  })),
  stats: rows => [
    ["Retailers", rows.length], ["Active", count(rows, "Active")],
    ["Inactive", count(rows, "Inactive")], ["Plans in use", unique(rows, "plan")],
  ],
};
