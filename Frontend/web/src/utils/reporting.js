export function localDay(timestamp) {
  const date = new Date(timestamp);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(value => String(value).padStart(2, "0")).join("-");
}

export function dateRange(preset, now = new Date()) {
  const start = new Date(now);
  const end = new Date(now);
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

