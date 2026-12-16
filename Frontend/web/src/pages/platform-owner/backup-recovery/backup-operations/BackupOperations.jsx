import { useEffect, useMemo, useState } from "react";
import { Alert, AlertIcon, Box, FormControl, FormLabel, SimpleGrid, Switch, Text, useToast } from "@chakra-ui/react";
import { BackupForm, BackupGrid, BackupHeader } from "../../../shared/settings/BackupLayout";
import { FaDatabase, FaExclamationTriangle, FaHistory, FaShieldAlt } from "react-icons/fa";
import BackupStats from "../../../shared/settings/BackupStats";
import BackupActivity from "../../../shared/settings/BackupActivity";
import { SelectInput, TextArea, TextInput } from "../../../../components/common/inputs";
import { createBackup, getApiErrorMessage, getBackupHistory, getBackupSchedule, saveBackupSchedule } from "../shared/backupApi";

const defaultSchedule = { frequency: "daily", backup_scope: "full", backup_time: "02:00", is_active: true };
const normalizeChoice = (value, fallback) => {
  const normalized = String(value ?? fallback).trim().replace(/^['"]|['"]$/g, "").toLowerCase();
  return normalized || fallback;
};

const BackupOperations = () => {
  const toast = useToast();
  const [backupScope, setBackupScope] = useState("database");
  const [notes, setNotes] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [schedule, setSchedule] = useState(defaultSchedule);
  const [configured, setConfigured] = useState(false);
  const [lastRunAt, setLastRunAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const [backupHistory, setBackupHistory] = useState([]);

  useEffect(() => {
    let isCurrent = true;
    getBackupSchedule()
      .then((response) => {
        if (!isCurrent) return;
        const data = response.data?.data;
        setSchedule({
          frequency: normalizeChoice(data.frequency, defaultSchedule.frequency),
          backup_scope: normalizeChoice(data.backup_scope, defaultSchedule.backup_scope),
          backup_time: data.backup_time?.slice(0, 5) || defaultSchedule.backup_time,
          is_active: data.is_active,
        });
        setLastRunAt(data.last_run_at);
        setConfigured(true);
      })
      .catch((requestError) => {
        if (!isCurrent) return;
        if (requestError.response?.status === 404) {
          setSchedule(defaultSchedule);
          setConfigured(false);
        } else {
          setScheduleError(getApiErrorMessage(requestError, "Unable to load the backup schedule."));
        }
      })
      .finally(() => { if (isCurrent) setLoading(false); });
    return () => { isCurrent = false; };
  }, []);

  useEffect(() => {
    getBackupHistory().then(setBackupHistory).catch(() => setBackupHistory([]));
  }, []);

  const summary = useMemo(() => {
    const successful = backupHistory.filter((item) => ["success", "restored"].includes(String(item.status).toLowerCase())).length;
    const failed = backupHistory.filter((item) => String(item.status).toLowerCase() === "failed").length;
    return { total: backupHistory.length, successful, failed };
  }, [backupHistory]);

  const handleCreateBackup = async (event) => {
    event.preventDefault();
    setCreating(true);
    setCreateError("");
    try {
      const response = await createBackup({ backup_scope: backupScope, notes });
      toast({
        title: "Backup created",
        description: response.data?.data?.file_name || response.data?.message,
        status: "success",
        duration: 3500,
      });
    } catch (requestError) {
      setCreateError(getApiErrorMessage(requestError, "Unable to create a backup."));
    } finally {
      setCreating(false);
    }
  };

  const handleSaveSchedule = async (event) => {
    event.preventDefault();
    setSaving(true);
    setScheduleError("");
    const backupTime = schedule.backup_time.length === 5 ? `${schedule.backup_time}:00` : schedule.backup_time;
    try {
      const response = await saveBackupSchedule({
        ...schedule,
        frequency: normalizeChoice(schedule.frequency, defaultSchedule.frequency),
        backup_scope: normalizeChoice(schedule.backup_scope, defaultSchedule.backup_scope),
        backup_time: backupTime,
      });
      const data = response.data?.data;
      setSchedule({
        frequency: normalizeChoice(data.frequency, defaultSchedule.frequency),
        backup_scope: normalizeChoice(data.backup_scope, defaultSchedule.backup_scope),
        backup_time: data.backup_time?.slice(0, 5) || schedule.backup_time,
        is_active: data.is_active,
      });
      setLastRunAt(data.last_run_at);
      setConfigured(true);
      toast({ title: "Backup schedule saved", description: response.data?.message, status: "success", duration: 3500, isClosable: true });
    } catch (requestError) {
      setScheduleError(getApiErrorMessage(requestError, "Unable to save the backup schedule."));
    } finally {
      setSaving(false);
    }
  };

  const updateSchedule = (field, value) => setSchedule((current) => ({ ...current, [field]: value }));

  return (
    <Box>
      <BackupHeader title="Backup Operations" fallback="/dashboard" historyPath="/backups/history"
        subtitle="Create a backup now or manage the automatic backup schedule." />
      <BackupStats cards={[
          { title: "Total backups", value: summary.total, icon: FaDatabase },
          { title: "Successful", value: summary.successful, icon: FaShieldAlt },
          { title: "Failed", value: summary.failed, icon: FaExclamationTriangle },
          { title: "Schedule", value: configured ? (schedule.is_active ? "Active" : "Paused") : "Not set", icon: FaHistory },
        ]} />
      <BackupActivity backupHistory={backupHistory} />
      <BackupGrid>
        <BackupForm title="Create a backup" description="Run a manual platform backup."
          error={createError} onSubmit={handleCreateBackup} loading={creating} action="Create backup">
          <SelectInput label="Backup scope" value={backupScope} onChange={(event) => setBackupScope(event.target.value)} isRequired>
            <option value="database">Database only</option>
            <option value="media">Media files only</option>
            <option value="full">Database and media</option>
          </SelectInput>
          <TextArea label="Notes (optional)" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={1000} rows={2} />
        </BackupForm>
        <BackupForm title="Automatic schedule" description="Set when recurring backups run."
          error={scheduleError} onSubmit={handleSaveSchedule} loading={saving} disabled={loading}
          action={configured ? "Save schedule" : "Create schedule"}>
          {!configured && !loading && !scheduleError && <Alert status="info" borderRadius="md"><AlertIcon />No schedule exists yet. Configure one below.</Alert>}
          <SimpleGrid columns={{ base: 1, lg: 2 }} spacing={3} alignItems="start">
            <SelectInput label="Frequency" value={schedule.frequency} onChange={(event) => updateSchedule("frequency", event.target.value)} isRequired>
              <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
            </SelectInput>
            <SelectInput label="Backup scope" value={schedule.backup_scope} onChange={(event) => updateSchedule("backup_scope", event.target.value)} isRequired>
              <option value="database">Database only</option><option value="media">Media files only</option><option value="full">Database and media</option>
            </SelectInput>
            <TextInput label="Backup time (server time)" type="time" value={schedule.backup_time} onChange={(event) => updateSchedule("backup_time", event.target.value)} isRequired />
          </SimpleGrid>
          <FormControl display="flex" alignItems="center">
            <FormLabel mb="0">Schedule active</FormLabel>
            <Switch isChecked={schedule.is_active} onChange={(event) => updateSchedule("is_active", event.target.checked)} />
          </FormControl>
          {configured && <Text fontSize="sm" color="gray.600">Last run: {lastRunAt ? new Date(lastRunAt).toLocaleString("en-IN") : "Not run yet"}</Text>}
        </BackupForm>
      </BackupGrid>
    </Box>
  );
};

export default BackupOperations;
