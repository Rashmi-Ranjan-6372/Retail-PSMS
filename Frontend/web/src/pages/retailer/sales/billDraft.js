export function readDraft(key, branch, customers) {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key));
    if (draft?.form?.branch !== branch || !Array.isArray(draft.lines) || !draft.lines.length) return null;
    const id = draft.form.customer;
    if (id && !customers.some(row => String(row.customer.id) === id && (!row.branch || String(row.branch) === branch))) {
      draft.form.customer = "";
      draft.form.search = "";
      draft.customerMissing = true;
    }
    return draft;
  } catch {
    return null;
  }
}

export function clearDraft(key) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // A browser with disabled storage must still allow checkout.
  }
}
