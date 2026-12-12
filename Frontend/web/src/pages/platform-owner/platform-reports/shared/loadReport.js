import api from "../../../../api/api";
import { ENDPOINTS } from "../../../../api/endpoints";

const endpoints = {
  retailers: ENDPOINTS.RETAILERS_FILTER,
  users: ENDPOINTS.USERS_FILTER,
  branches: ENDPOINTS.BRANCHES_FILTER,
  subscriptions: ENDPOINTS.RETAILER_SUBSCRIPTIONS,
  payments: ENDPOINTS.SUBSCRIPTION_PAYMENTS,
  settings: ENDPOINTS.PLATFORM_SETTINGS,
  backups: ENDPOINTS.BACKUP_HISTORY,
};

export async function loadSource(source, signal) {
  const { data } = await api.get(endpoints[source], {
    signal, params: source === "branches" ? { status: "all" } : undefined,
  });
  const payload = data?.data ?? data;
  if (source === "settings") {
    if (!payload?.timezone) throw new Error("Missing deployment settings");
    return { language: payload.language, timezone: payload.timezone };
  }
  const rows = Array.isArray(payload) ? payload : payload?.results;
  if (!Array.isArray(rows) || payload.next || data.next) throw new Error("Incomplete report data");
  return rows;
}

export async function loadReport(report, signal) {
  const entries = await Promise.all(report.sources.map(async source => [
    source, await loadSource(source, signal),
  ]));
  const data = Object.fromEntries(entries);
  return { rows: report.rows(data), settings: data.settings, refreshed: new Date() };
}
