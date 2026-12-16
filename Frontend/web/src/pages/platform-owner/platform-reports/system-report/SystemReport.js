import { count, day, label } from "../../../shared/reports/metrics.js";

export default {
  filename: "system-report",
  subtitle: "Review deployment settings and backup history by creation date.",
  sources: ["backups", "settings"],
  columns: { date: "Created", type: "Backup type", scope: "Scope", retailer: "Retailer", status: "Status" },
  rows: ({ backups }) => backups.map(b => ({
    date: day(b.created_at), type: label(b.backup_type), scope: label(b.backup_scope),
    retailer: b.retailer_name, status: label(b.status),
  })),
  stats: rows => [["Backups", rows.length], ["Successful", count(rows, "Success")],
    ["Restored", count(rows, "Restored")], ["Failed", count(rows, "Failed")]],
};
