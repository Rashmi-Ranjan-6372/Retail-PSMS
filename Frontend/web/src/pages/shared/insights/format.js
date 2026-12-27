import { money } from "../reports/metrics";

const amounts = new Set(["sales", "expenses", "dues", "supplier_dues", "profit", "cost_at_risk", "returns", "amount", "actual", "target"]);
const labels = { dues: "Customer dues", achieved_pct: "Achieved", health: "Health / 100", stocked: "Stocked / tracked", average_days: "Avg delivery days",
  above_lowest_pct: "Above lowest", change_pct: "Login change", received_pct: "Received share" };

export function display(key, value) {
  if (value == null) return "—";
  if (amounts.has(key)) return money(value);
  if (key.endsWith("_pct")) return value + "%";
  if (typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value)) return new Date(value).toLocaleString();
  return value;
}

export function heading(key) {
  return labels[key] || key.replaceAll("_", " ").replace(/^./, letter => letter.toUpperCase());
}
