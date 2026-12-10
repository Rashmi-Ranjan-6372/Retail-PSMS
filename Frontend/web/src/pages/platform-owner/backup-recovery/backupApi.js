import api from "../../../api/api";

export const createBackup = (payload) => api.post("/backups/create/", payload);

export const getBackupHistory = async () => {
  const response = await api.get("/backups/history/");
  return response.data?.data ?? [];
};

export const downloadBackup = (backupId) =>
  api.get(`/backups/download/${backupId}/`, { responseType: "blob" });

export const restoreBackup = (backupId) =>
  api.post("/backups/restore/", { backup_id: backupId });

export const getBackupSchedule = () => api.get("/backups/schedule/");

export const saveBackupSchedule = (payload) =>
  api.post("/backups/schedule/", payload);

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
