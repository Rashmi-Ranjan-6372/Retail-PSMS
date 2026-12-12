export function audienceFor(retailers, draft) {
  const selected = new Set(draft.recipients);
  const audience = draft.target === "selected"
    ? retailers.filter(row => selected.has(row.id))
    : retailers;
  const emails = new Set();
  for (const row of audience) {
    const address = row.email?.trim();
    if (address && /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(address)) emails.add(address.toLowerCase());
  }
  return { audience, emails: [...emails], missing: draft.target === "selected" ? selected.size - audience.length : 0 };
}

export function mailDraft(emails, subject, body) {
  if (!emails.length || !subject.trim() || !body.trim()) return "";
  const bcc = emails.map(address => encodeURIComponent(address).replace("%40", "@")).join(",");
  const link = "mailto:?bcc=" + bcc + "&subject=" + encodeURIComponent(subject.replace(/[\r\n]/g, " "))
    + "&body=" + encodeURIComponent(body.replace(/\r?\n/g, "\r\n"));
  return link.length <= 1900 ? link : "";
}
