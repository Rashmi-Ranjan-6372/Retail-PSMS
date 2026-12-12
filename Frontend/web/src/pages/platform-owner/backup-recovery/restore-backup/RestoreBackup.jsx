import { useEffect, useState } from "react";
import { Alert, AlertIcon, Badge, Box, Button, Spinner, Text, VStack, useToast } from "@chakra-ui/react";
import { useSearchParams } from "react-router-dom";
import { ConfirmModal, DataTable, PageHeader } from "../../../../components/common";
import FormCard from "../../../../components/common/cards/FormCard";
import { SelectInput } from "../../../../components/common/inputs";
import { getApiErrorMessage, getBackupHistory, restoreBackup } from "../shared/backupApi";
import { PageNavigation } from "../../../../components/common";

const RestoreBackup = () => {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [backups, setBackups] = useState([]);
  const [selectedId, setSelectedId] = useState(searchParams.get("backup_id") || "");
  const [loading, setLoading] = useState(true);
  const [restoring, setRestoring] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    getBackupHistory()
      .then((history) => {
        if (isCurrent) {
          setBackups(history.filter((backup) => ["success", "restored"].includes(backup.status)));
        }
      })
      .catch((requestError) => {
        if (isCurrent) setError(getApiErrorMessage(requestError, "Unable to load successful backups."));
      })
      .finally(() => { if (isCurrent) setLoading(false); });
    return () => { isCurrent = false; };
  }, []);

  const selectedBackup = backups.find((backup) => String(backup.id) === String(selectedId));

  const handleRestore = async () => {
    if (!selectedBackup) return;
    setRestoring(true);
    setError("");
    try {
      const response = await restoreBackup(selectedBackup.id);
      toast({ title: "Backup restored", description: response.data?.message || "The selected backup was restored.", status: "success", duration: 5000, isClosable: true });
      setBackups((current) => current.map((backup) =>
        backup.id === selectedBackup.id
          ? { ...backup, status: "restored", restored_at: new Date().toISOString() }
          : backup,
      ));
      setConfirmOpen(false);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to restore this backup."));
    } finally {
      setRestoring(false);
    }
  };

  const columns = [
    { Header: "Created", accessor: "created_at", Cell: (row) => row.created_at ? new Date(row.created_at).toLocaleString("en-IN") : "—" },
    { Header: "Backup file", accessor: "file_name" },
    { Header: "Scope", accessor: "backup_scope", Cell: (row) => <Text textTransform="capitalize">{row.backup_scope}</Text> },
    { Header: "Status", accessor: "status", Cell: (row) => <Badge colorScheme={row.status === "restored" ? "blue" : "green"}>{row.status}</Badge> },
    { Header: "Last restored", accessor: "restored_at", Cell: (row) => row.restored_at ? new Date(row.restored_at).toLocaleString("en-IN") : "—" },
  ];

  return (
    <Box>
      <PageNavigation fallback="/backups/history" />
      <PageHeader title="Restore Backup" subtitle="Restore the platform from a verified successful backup." mb={5} />
      {error && <Alert status="error" borderRadius="md" mb={4}><AlertIcon />{error}</Alert>}
      <FormCard sx={{ mb: 5, w: "100%", p: { base: 5, md: 7 } }}>
        <VStack align="stretch" spacing={4}>
          <Alert status="warning" borderRadius="md"><AlertIcon />Restoring replaces current platform data with the selected backup. Confirm the file and creation date before proceeding.</Alert>
          <SelectInput label="Successful backup" value={selectedId} onChange={(event) => {
              setSelectedId(event.target.value);
              const nextParams = new URLSearchParams(searchParams);
              if (event.target.value) nextParams.set("backup_id", event.target.value);
              else nextParams.delete("backup_id");
              setSearchParams(nextParams, { replace: true });
            }} placeholder={loading ? "Loading backups…" : "Select a backup"} isRequired isDisabled={loading}>
              {backups.map((backup) => <option key={backup.id} value={backup.id}>{backup.file_name} · {new Date(backup.created_at).toLocaleString("en-IN")} · {backup.status}</option>)}
          </SelectInput>
          {selectedBackup && <Text fontSize="sm" color="gray.600">Scope: {selectedBackup.backup_scope} · Size: {(selectedBackup.file_size / (1024 * 1024)).toFixed(2)} MB</Text>}
          <Button colorScheme="red" alignSelf="flex-start" isDisabled={!selectedBackup || loading} isLoading={restoring} onClick={() => setConfirmOpen(true)}>
            Restore selected backup
          </Button>
          {loading && <Spinner alignSelf="flex-start" size="sm" color="teal.500" />}
        </VStack>
      </FormCard>
      <Text mb={3} fontWeight="700">Available restore points</Text>
      <DataTable columns={columns} data={backups} emptyMessage={loading ? "Loading restore points…" : "No successful backups are available to restore."} />
      <ConfirmModal
        isOpen={confirmOpen}
        onClose={() => { if (!restoring) setConfirmOpen(false); }}
        onConfirm={handleRestore}
        isLoading={restoring}
        isDestructive
        title="Restore this backup?"
        message={selectedBackup ? `This will replace the current platform data with ${selectedBackup.file_name}. This action cannot be undone.` : "Select a successful backup to restore."}
        confirmText="Restore backup"
      />
    </Box>
  );
};

export default RestoreBackup;
