export default function groupNotifications(items) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const monday = new Date(today);
  monday.setDate(today.getDate() - (today.getDay() + 6) % 7);

  const groups = { Pinned: [], Today: [], Yesterday: [], "This week": [], Older: [] };
  for (const item of items) {
    const reminder = new Date(item.snoozed_until);
    const date = item.snoozed_until && reminder <= new Date() ? reminder : new Date(item.created_at);
    if (item.pinned) groups.Pinned.push(item);
    else if (date >= today) groups.Today.push(item);
    else if (date >= yesterday) groups.Yesterday.push(item);
    else if (date >= monday) groups["This week"].push(item);
    else groups.Older.push(item);
  }
  return Object.entries(groups).filter(([, rows]) => rows.length);
}
