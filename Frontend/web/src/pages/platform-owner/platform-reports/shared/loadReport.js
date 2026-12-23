import { readCollection } from "../../../../api/collection.js";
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
  if (source !== "settings") {
    return readCollection(api, endpoints[source], signal, source === "branches" ? { status: "all" } : {});
  }
  const { data } = await api.get(endpoints.settings, { signal });
  const payload = data?.data ?? data;
  if (!payload?.timezone) throw new Error("Missing deployment settings");
  return { language: payload.language, timezone: payload.timezone };
}

export async function loadReport(report, signal) {
  const entries = await Promise.all(report.sources.map(async source => [
    source, await loadSource(source, signal),
  ]));
  const data = Object.fromEntries(entries);
  return { rows: report.rows(data), settings: data.settings, refreshed: new Date() };
}
