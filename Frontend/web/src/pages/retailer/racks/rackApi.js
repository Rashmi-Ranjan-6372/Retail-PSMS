import api from "../../../api/api";
import { ENDPOINTS as E } from "../../../api/endpoints";
import { readCollection } from "../../../api/collection";
import { list } from "../masters/masterApi";
import { batchRows, defaults } from "./rackData";

export async function loadRacks(branch, history, signal, checks = false) {
  const read = endpoint => readCollection(api, endpoint, signal, { branch });
  const [settings, locations, preferences, allocations, batches, movements] = await Promise.all([
    read(E.RACK_SETTINGS), read(E.RACK_LOCATIONS), read(E.RACK_PREFERENCES), read(E.RACK_ALLOCATIONS),
    readCollection(api, E.STOCK_BATCHES, signal), history ? read(E.RACK_MOVEMENTS) : [],
  ]);
  return {
    checks: checks ? await read(E.RACK_CHECKS) : [],
    branch, settings: settings[0] ?? defaults,
    locations: locations.sort((a, b) => a.full_code.localeCompare(b.full_code, "en", { numeric: true })),
    preferences, allocations, movements, batches: batchRows(batches, allocations, branch),
  };
}

export const products = signal => list("products", true, signal);

export function saveRack(action, data, row, fields) {
  const branch = data.branch;
  const update = (endpoint, id, body) => api.patch(endpoint + id + "/", body);
  switch (action) {
    case "maintenance": return update(E.RACK_LOCATIONS, row.id, { maintenance: !row.maintenance });
    case "bulk": return api.post(E.RACK_BULK, { ...fields, branch });
    case "check": return api.post(E.RACK_CHECKS, fields);
    case "settings":
      return data.settings.id ? update(E.RACK_SETTINGS, data.settings.id, fields)
        : api.post(E.RACK_SETTINGS, { branch, ...fields });
    case "location":
      return row ? update(E.RACK_LOCATIONS, row.id, fields)
        : api.post(E.RACK_LOCATIONS, { branch, ...fields });
    case "toggle":
      return update(E.RACK_LOCATIONS, row.id, { is_active: !row.is_active });
    case "preference":
      return row ? update(E.RACK_PREFERENCES, row.id, { location: fields.location })
        : api.post(E.RACK_PREFERENCES, { branch, ...fields });
    case "remove":
      return api.delete(E.RACK_PREFERENCES + row.id + "/");
    case "move":
      return api.post(E.RACK_MOVEMENTS, { batch: row.id, ...fields });
    default:
      throw new Error("Unknown rack action");
  }
}

export async function receivingOptions(branch, signal) {
  const read = endpoint => readCollection(api, endpoint, signal, { branch });
  const [settings] = await read(E.RACK_SETTINGS);
  if (!settings?.enabled) return { branch, settings: defaults };
  const [locations, allocations, preferences] = await Promise.all([
    read(E.RACK_LOCATIONS), read(E.RACK_ALLOCATIONS), read(E.RACK_PREFERENCES),
  ]);
  return { branch, settings, locations, allocations, preferences };
}
