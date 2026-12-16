import { count, day, statusOf } from "../../../shared/reports/metrics.js";

function totalsByRetailer(records) {
  const counts = new Map();
  for (const { retailer } of records) counts.set(retailer, (counts.get(retailer) ?? 0) + 1);
  return counts;
}

export default {
  filename: "platform-overview",
  subtitle: "Compare retailers by registration date, current plan, active branches and assigned users.",
  sources: ["retailers", "branches", "users"],
  columns: { retailer: "Retailer", status: "Account status", plan: "Plan", branches: "Active branches", users: "Assigned users", date: "Registered" },
  rows({ retailers, branches, users }) {
    const outlets = totalsByRetailer(branches.filter(b => b.is_active && !b.deleted_at));
    const accounts = totalsByRetailer(users);
    return retailers.map(r => ({
      retailer: r.name, status: statusOf(r), plan: r.subscription_plan,
      branches: outlets.get(r.id) ?? 0, users: accounts.get(r.id) ?? 0, date: day(r.created_at),
    }));
  },
  stats: rows => [
    ["Retailers", rows.length], ["Active retailers", count(rows, "Active")],
    ["Active branches", rows.reduce((total, r) => total + r.branches, 0)],
    ["Assigned users", rows.reduce((total, r) => total + r.users, 0)],
  ],
};
