import { localDay, csvCell } from "../../../../utils/reporting.js";
export { dateRange } from "../../../../utils/reporting.js";

export function categoryOf(row) {
  if (row.event.startsWith("Backup schedule")) return "Backup schedule";
  if (row.event.startsWith("Platform email") || row.event.startsWith("Platform SMTP")) return "Platform email";
  return "Other";
}

const actions = [
  ["updated and deactivated", "Updated and deactivated", "warning"],
  ["deactivated", "Deactivated", "warning"],
  ["activated", "Activated", "success"],
  ["deleted", "Deleted", "danger"],
  ["created", "Created", "success"],
  ["updated", "Updated", "info"],
  ["test email sent", "Test sent", "info"],
];

export function actionOf(row) {
  const [, label, status] = actions.find(([suffix]) => row.event.endsWith(" " + suffix))
    ?? ["", "Other", "info"];
  return { label, status };
}

export function filterActivity(rows, { query, category, action, from, to }) {
  const term = query.trim().toLowerCase();
  return rows.filter(row => {
    const day = localDay(row.timestamp);
    return (!category || categoryOf(row) === category)
      && (!action || actionOf(row).label === action)
      && (!from || day >= from) && (!to || day <= to)
      && [row.event, row.actor].some(value => value?.toLowerCase().includes(term));
  });
}

export function activityCsv(rows) {
  return [
    ["Category", "Event", "User", "Timestamp (UTC)"],
    ...rows.map(row => [categoryOf(row), row.event, row.actor ?? "Account unavailable",
      new Date(row.timestamp).toISOString()]),
  ].map(fields => fields.map(csvCell).join(",")).join("\r\n");
}

export function downloadActivity(rows) {
  const blob = new Blob(["\uFEFF", activityCsv(rows)], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "recent-settings-activity-" + localDay(Date.now()) + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
