import { day, label, money } from "../platform-reports/shared/metrics.js";

export function dashboardMetrics({ retailers, subscriptions, payments, branches, backups }, now) {
  const month = new Date(now.getFullYear(), now.getMonth(), 1);
  const months = Array.from({ length: 6 }, (_, i) => {
    const start = new Date(month.getFullYear(), month.getMonth() - 5 + i, 1);
    return {
      key: day(start).slice(0, 7),
      label: start.toLocaleString("en-IN", { month: "short" }),
      revenue: 0, registrations: 0,
    };
  });
  const byMonth = new Map(months.map(item => [item.key, item]));
  const today = day(now);
  for (const retailer of retailers ?? []) {
    const date = day(retailer.created_at);
    const bucket = byMonth.get(date.slice(0, 7));
    if (bucket && date <= today) bucket.registrations++;
  }
  for (const payment of payments ?? []) {
    const date = day(payment.payment_date);
    const bucket = byMonth.get(date.slice(0, 7));
    if (bucket && date <= today && payment.payment_status === "success") {
      bucket.revenue += Math.round(Number(payment.amount) * 100);
    }
  }
  const active = subscriptions?.filter(row => row.is_active);
  const limit = new Date(now);
  limit.setDate(limit.getDate() + 30);
  const through = day(limit);
  const expiring = active?.filter(row => row.expiry_date >= today && row.expiry_date <= through)
    .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
  const distribution = new Map();
  for (const row of subscriptions ?? []) {
    const status = row.is_active ? "Active" : row.is_expired ? "Expired"
      : row.status === "active" ? "Upcoming" : label(row.status);
    distribution.set(status, (distribution.get(status) ?? 0) + 1);
  }
  const sortedPayments = payments?.slice().sort((a, b) =>
    (Date.parse(b.payment_date) || 0) - (Date.parse(a.payment_date) || 0));
  const pending = sortedPayments?.filter(p => p.payment_status === "pending");
  const failed = sortedPayments?.filter(p => p.payment_status === "failed");
  const lastBackup = backups?.[0];
  const backupStatus = !backups ? "—" : lastBackup ? label(lastBackup.status) : "No backups recorded";
  const pendingPaise = pending?.reduce((sum, p) => sum + Math.round(Number(p.amount) * 100), 0);
  return {
    overview: [
      ["Active retailers", retailers?.filter(r => r.is_active).length, "/reports/retailers"],
      ["New retailers this month", retailers && months.at(-1).registrations, "/retailers/statistics"],
      ["Active branches", branches?.filter(b => b.is_active && !b.deleted_at).length, "/reports/branches"],
      ["Pending payment value", pending && money(pendingPaise / 100), "/reports/revenue"],
      ["Failed payments", failed?.length, "/subscriptions/history"],
      ["Latest backup", lastBackup ? backupStatus + " · " + new Date(lastBackup.created_at).toLocaleString() : backupStatus,
        "/backups/history"],
    ],
    paymentLists: {
      all: sortedPayments?.slice(0, 5),
      pending: pending?.slice(0, 5),
      failed: failed?.slice(0, 5),
    },
    stats: [
      ["Total retailers", retailers?.length ?? "—"],
      ["Active subscriptions", active?.length ?? "—"],
      ["Revenue this month", payments ? money(months.at(-1).revenue / 100) : "—"],
      ["Pending payments", pending?.length ?? "—"],
    ],
    revenue: payments && months.map(m => ({ label: m.label, value: m.revenue / 100 })),
    registrations: retailers && months.map(m => ({ label: m.label, value: m.registrations })),
    distribution: subscriptions && Array.from(distribution, ([label, value]) => ({ label, value })),
    expiring,
  };
}
