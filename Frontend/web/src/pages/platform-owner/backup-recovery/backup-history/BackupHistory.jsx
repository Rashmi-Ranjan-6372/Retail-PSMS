import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, Box } from "@chakra-ui/react";
import { useNavigate } from "react-router-dom";
import { FaDownload, FaUndo } from "react-icons/fa";
import { DataTable } from "../../../../components/common";
import { BackupActions, BackupHeader } from "../../../shared/settings/BackupLayout";
import { downloadBackup, getApiErrorMessage, getBackupHistory } from "../shared/backupApi";

const formatSize = (bytes = 0) => {
  if (!bytes) return "—";
  const megabytes = bytes / (1024 * 1024);
  return megabytes >= 1024 ? `${(megabytes / 1024).toFixed(2)} GB` : `${megabytes.toFixed(2)} MB`;
};

const formatDate = (value) => value
  ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
  : "—";

const BackupHistory = () => {
  const navigate = useNavigate();
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);
  const [error, setError] = useState("");

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setBackups(await getBackupHistory());
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to load backup history."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isCurrent = true;
    getBackupHistory()
      .then((items) => { if (isCurrent) setBackups(items); })
      .catch((requestError) => {
        if (isCurrent) setError(getApiErrorMessage(requestError, "Unable to load backup history."));
      })
      .finally(() => { if (isCurrent) setLoading(false); });
    return () => { isCurrent = false; };
  }, []);

  const handleDownload = async (backup) => {
    setDownloadingId(backup.id);
    setError("");
    try {
      const response = await downloadBackup(backup.id);
      const blobUrl = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = backup.file_name || "backup";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to download this backup."));
    } finally {
      setDownloadingId(null);
    }
  };

  const columns = useMemo(() => [
    { Header: "Created", accessor: "created_at", Cell: (row) => formatDate(row.created_at) },
    { Header: "File", accessor: "file_name", Cell: (row) => <Box fontWeight="600" wordBreak="break-word">{row.file_name}</Box> },
    { Header: "Type", accessor: "backup_type", Cell: (row) => <Box textTransform="capitalize">{row.backup_type}</Box> },
    { Header: "Scope", accessor: "backup_scope", Cell: (row) => <Box textTransform="capitalize">{row.backup_scope}</Box> },
    { Header: "Size", accessor: "file_size", Cell: (row) => formatSize(row.file_size) },
    { Header: "Status", accessor: "status", Cell: (row) => <Badge colorScheme={row.status === "success" || row.status === "restored" ? "green" : row.status === "failed" ? "red" : "orange"}>{row.status}</Badge> },
    {
      Header: "Actions",
      accessor: "actions",
      align: "right",
      sortable: false,
      Cell: (row) => (
        <BackupActions name={row.file_name || "backup"} actions={[
          { label: downloadingId === row.id ? "Downloading…" : "Download", icon: <FaDownload />,
            disabled: !["success", "restored"].includes(row.status) || downloadingId === row.id,
            onClick: () => handleDownload(row) },
          { label: "Restore", icon: <FaUndo />, disabled: !["success", "restored"].includes(row.status),
            onClick: () => navigate(`/backups/restore?backup_id=${row.id}`) },
        ]} />
      ),
    },
  ], [downloadingId, navigate]);

  return (
    <Box>
      <BackupHeader title="Backup History" fallback="/backups/operations" error={error}
        subtitle="Review completed and failed platform backups, then download or restore a successful backup."
        onRefresh={loadHistory} loading={loading} />
      <DataTable columns={columns} data={backups} emptyMessage={loading ? "Loading backup history…" : "No backups have been created yet."} />
    </Box>
  );
};

export default BackupHistory;
