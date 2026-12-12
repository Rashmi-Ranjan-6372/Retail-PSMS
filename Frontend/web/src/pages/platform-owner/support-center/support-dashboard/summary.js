import { localDay } from "../../../../utils/reporting.js";
import { priorities, statuses } from "../shared/tickets.js";

export function supportSummary(tickets, now) {
  const counts = Object.fromEntries(Object.keys(statuses).map(key => [key, 0]));
  const daily = new Map();
  for (let offset = 6; offset >= 0; offset--) {
    const date = new Date(now);
    date.setDate(date.getDate() - offset);
    daily.set(localDay(date), { label: date.toLocaleDateString("en-IN", { weekday: "short" }), value: 0 });
  }
  for (const ticket of tickets) {
    counts[ticket.status]++;
    const bucket = daily.get(localDay(ticket.created_at));
    if (bucket) bucket.value++;
  }
  const rank = Object.keys(priorities);
  const outstanding = tickets.filter(t => t.status === "open" || t.status === "in_progress")
    .sort((a, b) => rank.indexOf(a.priority) - rank.indexOf(b.priority)
      || Date.parse(a.created_at) - Date.parse(b.created_at));
  return {
    stats: [
      ["Total tickets", tickets.length], ["Open", counts.open], ["In progress", counts.in_progress],
      ["Critical outstanding", outstanding.filter(t => t.priority === "critical").length],
    ],
    outstanding,
    trend: [...daily.values()],
    week: [...daily.values()].reduce((sum, item) => sum + item.value, 0),
  };
}
