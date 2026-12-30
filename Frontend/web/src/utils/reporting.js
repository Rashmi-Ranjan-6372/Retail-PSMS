export function localDay(timestamp) {
  const date = new Date(timestamp);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(value => String(value).padStart(2, "0")).join("-");
}

export const datePresets = [
  "Today",
  "Yesterday",
  "Last 7 days",
  "Last 30 days",
  "This month",
  "Last month",
];

export function restoreReportFilters(filters, now = new Date()) {
  if (!datePresets.includes(filters.range)) return filters;
  return { ...filters, ...dateRange(filters.range, now) };
}

export function dateRange(preset, now = new Date()) {
  const start = new Date(now);
  const end = new Date(now);
  if (preset === "This month" || preset === "Last month") {
    start.setDate(1);
    if (preset === "Last month") {
      start.setMonth(start.getMonth() - 1);
      end.setDate(0);
    }
    return { from: localDay(start), to: localDay(end) };
  }
  if (preset === "Yesterday") end.setDate(end.getDate() - 1);
  const days = { Today: 0, Yesterday: 1, "Last 7 days": 6, "Last 30 days": 29 };
  start.setDate(start.getDate() - days[preset]);
  return { from: localDay(start), to: localDay(end) };
}

export function csvCell(value) {
  const text = String(value);
  const safe = /^[\s]*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
export const money = amount => currency.format(amount);

// ISO date-only strings use UTC midnight, so daylight saving cannot change the count.
export function daysToExpiry(expiry, today) {
  return (Date.parse(expiry) - Date.parse(today)) / 86400000;
}
