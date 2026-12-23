import api from "../../../../api/api";
import { ENDPOINTS } from "../../../../api/endpoints";

export const createBackup = (payload) => api.post(ENDPOINTS.CREATE_BACKUP, payload);

export const getBackupPage = async (params, signal) => {
  const response = await api.get(ENDPOINTS.BACKUP_HISTORY, { params, signal });
  return response.data;
};

export const getBackupHistory = async () => {
  const response = await api.get(ENDPOINTS.BACKUP_HISTORY);
  return response.data?.data ?? [];
};

export const downloadBackup = (backupId) =>
  api.get(ENDPOINTS.DOWNLOAD_BACKUP(backupId), { responseType: "blob" });

export const restoreBackup = (backupId) =>
  api.post(ENDPOINTS.RESTORE_BACKUP, { backup_id: backupId });

export const getBackupSchedule = () => api.get(ENDPOINTS.BACKUP_SCHEDULE);

export const saveBackupSchedule = (payload) =>
  api.post(ENDPOINTS.BACKUP_SCHEDULE, payload);

export const getApiErrorMessage = (error, fallback) => {
  const data = error?.response?.data;
  if (typeof data === "string") return data;
  if (data?.message || data?.detail) return data.message || data.detail;

  const fieldErrors = Object.entries(data || {})
    .map(([field, messages]) => {
      const details = Array.isArray(messages) ? messages.join(" ") : String(messages);
      return `${field}: ${details}`;
    })
    .filter(Boolean);

  return fieldErrors.length ? fieldErrors.join(" ") : fallback;
};
