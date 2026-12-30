export function dailyChange(chart) {
  if (!chart || chart.length < 3) return null;
  const current = chart.at(-2);
  const previous = chart.at(-3);
  const amount = Number(current.value);
  const base = Number(previous.value);
  if (![amount, base].every(Number.isFinite)) return null;
  const percent = base ? (amount - base) / base * 100 : amount ? null : 0;
  return { current, previous, percent };
}
