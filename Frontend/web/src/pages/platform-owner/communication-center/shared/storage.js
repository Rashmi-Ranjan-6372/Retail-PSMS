export function storageKey(account) {
  if (account == null || account === "") throw new Error("Missing account");
  return "psms.communications.v1." + account;
}

export function read(account) {
  const key = storageKey(account);
  const value = JSON.parse(localStorage.getItem(key) || '{"drafts":[],"custom":{}}');
  if (!Array.isArray(value?.drafts) || !value.custom || typeof value.custom !== "object") {
    throw new Error("Invalid data");
  }
  return value;
}

export function write(account, update) {
  const next = update(read(account));
  localStorage.setItem(storageKey(account), JSON.stringify(next));
  return next;
}

export function withDraft(current, draft) {
  return { ...current, drafts: [draft, ...current.drafts.filter(item => item.key !== draft.key)] };
}
