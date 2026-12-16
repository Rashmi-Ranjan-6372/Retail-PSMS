import { count, day, names, statusOf } from "../../../shared/reports/metrics.js";

export default {
  filename: "branches",
  subtitle: "Review branches by retailer, creation date and current status.",
  sources: ["branches", "retailers"],
  columns: { branch: "Branch", retailer: "Retailer", status: "Status", date: "Created" },
  rows({ branches, retailers }) {
    const stores = names(retailers);
    return branches.map(b => ({
      branch: b.name, retailer: stores.get(b.retailer), status: b.deleted_at ? "Deleted" : statusOf(b),
      date: day(b.created_at),
    }));
  },
  stats: rows => [["Branches", rows.length], ...["Active", "Inactive", "Deleted"].map(s => [s, count(rows, s)])],
};
