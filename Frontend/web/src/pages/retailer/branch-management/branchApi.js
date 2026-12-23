import { readPages } from "../../../api/collection.js";
import api from "../../../api/api.js";
import { ENDPOINTS } from "../../../api/endpoints.js";

export async function loadBranches(signal) {
  const { records, metadata } = await readPages(api, ENDPOINTS.BRANCHES_FILTER, signal, { status: "all" });
  return { ...metadata, data: records };
}

export async function saveBranch(id, form) {
  const response = id
    ? await api.patch(ENDPOINTS.UPDATE_BRANCH(id), form)
    : await api.post(ENDPOINTS.CREATE_BRANCH, form);
  return response.data.data;
}

export function changeBranchStatus(row) {
  return api.patch(row.is_active ? ENDPOINTS.DEACTIVATE_BRANCH(row.id) : ENDPOINTS.RESTORE_BRANCH(row.id));
}
