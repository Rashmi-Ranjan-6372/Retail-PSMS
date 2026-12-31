const calendar = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
});

export function tableDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : calendar.format(date);
}

// Pair adjacent visible fields only, so custom order and visibility remain authoritative.
export function groupColumns(columns) {
  const groups = [];
  for (const column of columns) {
    const previous = groups.at(-1);
    if (column.secondaryOf && column.secondaryOf === previous?.[0].accessor && previous.length === 1) {
      previous.push(column);
    } else {
      groups.push([column]);
    }
  }
  return groups;
}

const measures = new Set(["total", "current_users", "current_branches", "amount", "qty", "quantity", "units", "available_qty",
  "reserved_qty", "adjustment_qty", "credit_limit", "discount", "mrp"]);

export function alignment(column) {
  if (column.align) return column.align;
  if (measures.has(column.accessor)) return "right";
  if (["status", "is_active", "payment_status"].includes(column.accessor)) return "center";
  return "left";
}
