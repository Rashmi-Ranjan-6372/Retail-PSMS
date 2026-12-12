import { localDay } from "../../../../utils/reporting.js";

export const statuses = { open: "Open", in_progress: "In Progress", resolved: "Resolved", closed: "Closed" };
export const priorities = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };
export const tones = {
  open: "info", in_progress: "warning", resolved: "success", closed: "inactive",
  critical: "danger", high: "warning", medium: "info", low: "inactive",
};
export const category = row => row.category_name || "Uncategorized";
export const dateTime = value => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
export const options = values => Object.entries(values).map(([value, label]) => ({ value, label }));
export const emptyFilters = { search: "", category: "", status: "", priority: "", from: "", to: "" };

export function filterTickets(rows, filters) {
  const query = filters.search.trim().toLowerCase();
  return rows.filter(row => {
    const day = localDay(row.created_at);
    return (!filters.status || row.status === filters.status)
      && (!filters.priority || row.priority === filters.priority)
      && (!filters.category || category(row) === filters.category)
      && (!filters.from || day >= filters.from) && (!filters.to || day <= filters.to)
      && (!query || [row.subject, row.retailer_name, row.branch_name, row.created_by_name,
        row.assigned_to_name, category(row)].some(value => value?.toLowerCase().includes(query)));
  });
}

export function categoryRows(rows) {
  const groups = new Map();
  for (const row of rows) {
    const name = category(row);
    if (!groups.has(name)) groups.set(name, { name, total: 0, open: 0, in_progress: 0, resolved: 0, closed: 0 });
    const group = groups.get(name);
    group.total++;
    group[row.status]++;
  }
  return [...groups.values()].sort((a, b) => b.total - a.total);
}

export const fileTypes = ".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.webp,.zip";
export function fileError(file) {
  if (!file) return "";
  if (file.size > 10 * 1024 * 1024) return "Choose a file no larger than 10 MB.";
  if (!file.size || !fileTypes.split(",").some(ext => file.name.toLowerCase().endsWith(ext))) {
    return "Choose a non-empty document, spreadsheet, image or ZIP file.";
  }
  return "";
}
