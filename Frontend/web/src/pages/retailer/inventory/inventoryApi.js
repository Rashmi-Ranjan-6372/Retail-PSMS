import api from "../../../api/api.js";
import { ENDPOINTS } from "../../../api/endpoints.js";
import { inventoryRows } from "./catalog.js";

export async function allRecords(endpoint, signal, client = api) {
  const records = [];
  for (let page = 1; ; page++) {
    const { data } = await client.get(endpoint, { signal, params: { page } });
    const rows = data.results ?? data.data ?? data;
    if (!Array.isArray(rows) || (data.next && !rows.length)) throw new Error("Invalid inventory response");
    records.push(...rows);
    if (!data.next) return records;
  }
}

export async function loadInventory(report, signal, client = api) {
  const [records, access] = await Promise.all([
    allRecords(report.endpoint, signal, client),
    client.get(ENDPOINTS.INVENTORY_ACCESS, { signal }).then(response => response.data).catch(() => null),
  ]);
  const verified = access && Object.hasOwn(access, "write_error") && Object.hasOwn(access, "transfer_error");
  const blocked = verified
    ? access.write_error || (report.endpoint === ENDPOINTS.STOCK_TRANSFERS && access.transfer_error)
    : "Could not verify your subscription. Refresh to try again.";
  return {
    rows: inventoryRows(report, records),
    refreshed: new Date(),
    access: verified ? access : null,
    actionDisabled: Boolean(blocked),
    notice: blocked,
  };
}
