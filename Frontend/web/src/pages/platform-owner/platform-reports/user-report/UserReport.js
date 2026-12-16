import { label, names, unique } from "../../../shared/reports/metrics.js";

export default {
  filename: "users",
  subtitle: "Review current user roles and retailer and branch assignments.",
  sources: ["users", "retailers", "branches"],
  columns: { user: "Username", status: "Role", retailer: "Retailer", branch: "Branch" },
  rows({ users, retailers, branches }) {
    const stores = names(retailers);
    const outlets = names(branches);
    return users.map(u => ({
      user: u.username, status: label(u.role), retailer: stores.get(u.retailer), branch: outlets.get(u.branch),
    }));
  },
  stats: rows => [["Users", rows.length], ["Roles", unique(rows, "status")],
    ["With retailer", rows.filter(r => r.retailer).length], ["With branch", rows.filter(r => r.branch).length]],
};
