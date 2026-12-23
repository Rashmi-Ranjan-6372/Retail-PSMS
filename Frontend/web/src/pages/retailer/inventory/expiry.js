// Calculate in paise so the preview agrees with the server's decimal amounts.
export function removalPreview(batch, quantity, credit) {
  const units = Number(quantity);
  if (!Number.isInteger(units) || units < 1 || units > batch.quantity) return null;
  const cost = Math.round(Number(batch.unit_cost) * 100) * units;
  if (!/^\d+(\.\d{1,2})?$/.test(credit)) return null;
  const reimbursement = Math.round(Number(credit) * 100);
  if (reimbursement > cost) return null;
  return { cost: cost / 100, loss: (cost - reimbursement) / 100 };
}
