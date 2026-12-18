import { localDay, csvCell } from "../../../utils/reporting.js";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
export const money = amount => currency.format(amount);
export const statusOf = row => row.is_active ? "Active" : "Inactive";
export const label = value => value ? value.replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase()) : "Unknown";
export const names = rows => new Map(rows.map(row => [row.id, row.name]));
export const count = (rows, status) => rows.filter(row => row.status === status).length;
export const unique = (rows, key) => new Set(rows.map(row => row[key]).filter(Boolean)).size;
export const day = value => !value ? "" : /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : localDay(value);

export function filterRows(rows, { query, status, from, to, branch, paymentMethod }) {
  const term = query.trim().toLowerCase();
  return rows.filter(row => (!branch || String(row.branch) === branch) && (!status || status === row.status)
    && (!paymentMethod || row.methods?.includes(paymentMethod))
    && (!from || row.date >= from) && (!to || (row.date && row.date <= to))
    && (!term || Object.values(row).some(value => String(value ?? "").toLowerCase().includes(term))));
}

export function exportRows(report, rows) {
  const fields = Object.keys(report.columns).filter(key => key !== "actions");
  const content = [Object.values(report.columns), ...rows.map(row => fields.map(key => row[key] ?? ""))]
    .map(values => values.map(csvCell).join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" }));
  link.download = report.filename + "-" + localDay(Date.now()) + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
