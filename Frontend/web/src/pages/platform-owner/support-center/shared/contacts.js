export function indexContacts(retailers) {
  const byId = new Map();
  const byName = new Map();
  for (const { id, name, owner_name, mobile, email } of retailers) {
    const contact = { owner: owner_name, mobile, email };
    byId.set(id, contact);
    // The list endpoint only supplies a name. Duplicate names require ticket details.
    byName.set(name, byName.has(name) ? null : contact);
  }
  return { byId, byName };
}
