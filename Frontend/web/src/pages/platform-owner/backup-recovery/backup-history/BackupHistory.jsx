import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, AlertIcon, Badge, Box, Button, IconButton, Menu, MenuButton, MenuItem, MenuList, Portal } from "@chakra-ui/react";
import { useNavigate } from "react-router-dom";
import { FaDownload, FaEllipsisV, FaUndo } from "react-icons/fa";
import { DataTable, PageHeader } from "../../../../components/common";
import navbarStyles from "../../../../styles/components/layout/navbar";
import { colors } from "../../../../styles/common/colors";
import { tableActionButton } from "../../../../styles/components/buttons/iconButton";
import { PageNavigation } from "../../../../components/common";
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
        <Menu placement="bottom-end">
          <MenuButton
            as={IconButton}
            icon={<FaEllipsisV />}
            aria-label={`Actions for ${row.file_name || "backup"}`}
            sx={{ ...tableActionButton, color: colors.textSecondary }}
          />
          <Portal>
            <MenuList sx={{ ...navbarStyles.menuList, minW: "170px", p: 2 }} zIndex="dropdown">
              <MenuItem
                icon={<FaDownload />}
                sx={navbarStyles.menuItem}
                isDisabled={!['success', 'restored'].includes(row.status) || downloadingId === row.id}
                onClick={() => handleDownload(row)}
              >
                {downloadingId === row.id ? "Downloading…" : "Download"}
              </MenuItem>
              <MenuItem
                icon={<FaUndo />}
                sx={navbarStyles.menuItem}
                isDisabled={!['success', 'restored'].includes(row.status)}
                onClick={() => navigate(`/backups/restore?backup_id=${row.id}`)}
              >
                Restore
              </MenuItem>
            </MenuList>
          </Portal>
        </Menu>
      ),
    },
  ], [downloadingId, navigate]);

  return (
    <Box>
      <PageNavigation fallback="/backups/operations" />
      <PageHeader title="Backup History" subtitle="Review completed and failed platform backups, then download or restore a successful backup." mb={5}>
        <Button variant="outline" onClick={loadHistory} isLoading={loading}>Refresh</Button>
      </PageHeader>
      {error && <Alert status="error" borderRadius="md" mb={4}><AlertIcon />{error}</Alert>}
      <DataTable columns={columns} data={backups} emptyMessage={loading ? "Loading backup history…" : "No backups have been created yet."} />
    </Box>
  );
};

export default BackupHistory;
