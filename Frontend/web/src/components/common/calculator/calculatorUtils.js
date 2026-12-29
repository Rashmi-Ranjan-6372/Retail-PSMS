export const initial = { display: "0", left: null, operator: "", fresh: true };

function decimal(number) {
  if (!Number.isFinite(number)) throw new Error("Number too large");
  return String(Number(number.toPrecision(14)));
}

export function press(state, key) {
  const { display, left, operator, fresh } = state;
  const right = Number(display);
  if (key === "AC") return initial;
  if (/^[0-9.]$/.test(key)) {
    let value = fresh ? "" : display;
    if (key === "." && value.includes(".")) return state;
    if (value.replace(/[-.]/g, "").length >= 14) return state;
    if (key === "." && !value) value = "0";
    if (value === "0" && key !== ".") value = "";
    return { ...state, display: value + key, fresh: false };
  }
  if (key === "⌫") {
    if (fresh) return operator ? state : initial;
    const value = display.slice(0, -1);
    return { ...state, display: !value || value === "-" ? "0" : value };
  }
  if (key === "±") {
    if (fresh && operator) return { ...state, display: "-0", fresh: false };
    return { ...state, display: display.startsWith("-") ? display.slice(1) : "-" + display, fresh: false };
  }
  if (key === "%") {
    const base = operator === "+" || operator === "−" ? left : 1;
    return { ...state, display: decimal(base * right / 100), fresh: false };
  }
  if (!["+", "−", "×", "÷", "="].includes(key)) return state;
  let result = right;
  if (operator && !fresh) {
    if (operator === "÷" && right === 0) throw new Error("Cannot divide by zero");
    if (operator === "+") result = left + right;
    if (operator === "−") result = left - right;
    if (operator === "×") result = left * right;
    if (operator === "÷") result = left / right;
  }
  const value = decimal(result);
  if (key === "=") return { ...initial, display: value };
  return { display: value, left: Number(value), operator: key, fresh: true };
}

export function businessResult(mode, first, second, included) {
  const amount = Number(first);
  const rate = Number(second);
  if (first === "" || second === "" || !Number.isFinite(amount) || !Number.isFinite(rate) || amount < 0 || rate < 0)
    throw new Error("Enter two non-negative numbers.");
  const rupees = value => "₹" + value.toFixed(2);
  if (mode === "Margin") {
    if (!rate) throw new Error("Selling price must be greater than zero.");
    const profit = rate - amount;
    return { expression: "Cost " + rupees(amount) + " · Sale " + rupees(rate),
      detail: "Profit " + rupees(profit), value: (profit / rate * 100).toFixed(2), suffix: "%" };
  }
  if (mode === "Discount" && rate > 100) throw new Error("Discount cannot exceed 100%.");
  const subtract = mode === "Discount" || included;
  const change = Math.round(amount * rate * 100 / (mode === "GST" && included ? 100 + rate : 100));
  const total = (Math.round(amount * 100) + (subtract ? -change : change)) / 100;
  return { expression: rupees(amount) + (subtract ? " − " : " + ") + rate + "% " + mode,
    detail: (mode === "Discount" ? "Saved " : "GST ") + rupees(change / 100),
    value: total.toFixed(2), prefix: "₹" };
}
