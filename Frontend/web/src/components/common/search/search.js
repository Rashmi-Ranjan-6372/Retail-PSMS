import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import platformOwnerSidebar from "../../../config/navigation/platformOwnerSidebar";
import { accountMenu } from "../../../pages/shared/account/menu";

export function searchPages(role, term) {
  const pages = [
    { label: "Dashboard", path: "/dashboard" },
    { label: "Notifications", path: "/notifications" },
    ...accountMenu,
  ];
  if (role === "platform_owner") {
    for (const section of platformOwnerSidebar) {
      if (section.id === "payment-management") continue;
      for (const item of section.children ?? []) {
        pages.push({ ...item, detail: section.label });
      }
    }
    pages.push({ label: "Add Retailer", path: "/retailers/create" },
      { label: "Payment History", path: "/subscriptions/history" });
  }
  if (["admin", "superadmin"].includes(role)) {
    pages.push({ label: "Financial Years", path: "/settings/financial-years" });
  }
  if (role === "superadmin") {
    pages.push({ label: "Retailer Email Configuration", path: "/email-config/retailers" });
  }
  if (!term) return pages.slice(0, 3);
  const words = term.toLowerCase().split(/\s+/);
  return pages.filter(({ label, detail = "" }) =>
    words.every(word => (label + " " + detail).toLowerCase().includes(word)))
    .sort((a, b) => Number(b.label.toLowerCase().includes(term.toLowerCase())) -
      Number(a.label.toLowerCase().includes(term.toLowerCase())))
    .slice(0, 7);
}

async function rows(url, signal, search) {
  const { data } = await api.get(url, { signal, params: search ? { search } : undefined });
  const payload = data?.data ?? data;
  const list = payload?.results ?? payload;
  if (!Array.isArray(list)) throw new Error("Search unavailable");
  return list;
}

// These endpoints return whole lists. Reuse them only while the dropdown is open.
export function loadLists(signal) {
  return Promise.allSettled([
    rows(ENDPOINTS.SUPPORT_TICKETS, signal),
    rows(ENDPOINTS.SUBSCRIPTION_PLANS, signal),
    rows(ENDPOINTS.SUBSCRIPTION_PAYMENTS, signal),
  ]);
}

export async function searchRecords(term, signal, lists) {
  const [filtered, local] = await Promise.all([
    Promise.allSettled([
      rows(ENDPOINTS.RETAILERS_FILTER, signal, term),
      rows(ENDPOINTS.USERS_FILTER, signal, term),
    ]), lists,
  ]);
  const sources = [...filtered, ...local];
  const [retailers, users, tickets, plans, payments] = sources.map(result => result.value ?? []);
  const matches = (...fields) => fields.join(" ").toLowerCase().includes(term.toLowerCase());
  const names = new Set(payments.filter(p => matches(p.retailer_name, p.plan_name))
    .map(p => p.retailer_name).filter(Boolean));
  return {
    failed: sources.some(result => result.status === "rejected"),
    groups: {
      Retailers: retailers.slice(0, 4).map(r => ({
        label: r.name, detail: r.owner_name, path: "/retailers/" + r.id,
      })),
      Users: users.slice(0, 3).map(u => ({
        label: u.username, detail: u.email, path: "/reports/users", query: u.username,
      })),
      "Support tickets": tickets.filter(t => matches(t.subject, t.retailer_name)).slice(0, 3).map(t => ({
        label: t.subject, detail: t.retailer_name, path: "/support/tickets", ticketId: t.id,
      })),
      Plans: plans.filter(p => matches(p.name)).slice(0, 3).map(p => ({
        label: p.name, path: "/subscriptions/plans", query: p.name,
      })),
      Payments: [...names].slice(0, 3).map(name => ({
        label: name, detail: "View payments", path: "/reports/revenue", query: name,
      })),
    },
  };
}
