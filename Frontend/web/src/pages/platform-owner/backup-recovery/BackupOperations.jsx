import { useEffect, useMemo, useState } from "react";
import { Alert, AlertIcon, Box, Button, FormControl, FormLabel, SimpleGrid, Switch, Text, VStack, useToast } from "@chakra-ui/react";
import { useNavigate } from "react-router-dom";
import { PageNavigation } from "../../../components/common";
import { FaDatabase, FaExclamationTriangle, FaHistory, FaShieldAlt } from "react-icons/fa";
import PageHeader from "../../../components/common/layout/PageHeader";
import FormCard from "../../../components/common/cards/FormCard";
import StatCard from "../../../components/common/cards/StatCard";
import InsightCard from "../../../components/common/cards/InsightCard";
import BarChart from "../../../components/common/charts/BarChart";
import { SelectInput, TextArea, TextInput } from "../../../components/common/inputs";
import { createBackup, getApiErrorMessage, getBackupHistory, getBackupSchedule, saveBackupSchedule } from "./backupApi";
import { colors } from "../../../styles/common/colors";

const defaultSchedule = { frequency: "daily", backup_scope: "full", backup_time: "02:00", is_active: true };
const normalizeChoice = (value, fallback) => {
  const normalized = String(value ?? fallback).trim().replace(/^['"]|['"]$/g, "").toLowerCase();
  return normalized || fallback;
};
const cardSx = { w: "100%", p: { base: 3, md: 4 } };

const BackupOperations = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const [backupScope, setBackupScope] = useState("database");
  const [notes, setNotes] = useState("");
  const [createdBackup, setCreatedBackup] = useState(null);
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
    const activity = Array.from({ length: 7 }, (_, offset) => {
      const day = new Date();
      day.setHours(0, 0, 0, 0);
      day.setDate(day.getDate() - (6 - offset));
      const nextDay = new Date(day);
      nextDay.setDate(day.getDate() + 1);
      const count = backupHistory.filter((item) => {
        const createdAt = new Date(item.created_at);
        return createdAt >= day && createdAt < nextDay;
      }).length;
      return { label: day.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }), value: count };
    });
    return { total: backupHistory.length, successful, failed, activity };
  }, [backupHistory]);

  const handleCreateBackup = async (event) => {
    event.preventDefault();
    setCreating(true);
    setCreateError("");
    setCreatedBackup(null);
    try {
      const response = await createBackup({ backup_scope: backupScope, notes });
      setCreatedBackup(response.data?.data);
      toast({ title: "Backup created", description: response.data?.message, status: "success", duration: 3500, isClosable: true });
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
      <PageNavigation fallback="/dashboard" />
      <PageHeader title="Backup Operations" subtitle="Create a backup now or manage the automatic backup schedule." mb={3} />
      <SimpleGrid columns={{ base: 2, md: 4 }} spacing={3} mb={4}>
        {[
          { title: "Total backups", value: summary.total, icon: FaDatabase, color: colors.primary, tint: colors.mintTint },
          { title: "Successful", value: summary.successful, icon: FaShieldAlt, color: colors.success, tint: colors.successBg },
          { title: "Failed", value: summary.failed, icon: FaExclamationTriangle, color: colors.danger, tint: colors.dangerBg },
          { title: "Schedule", value: configured ? (schedule.is_active ? "Active" : "Paused") : "Not set", icon: FaHistory, color: colors.violetAccent, tint: colors.violetTint },
        ].map(({ title, value, icon: Icon, color, tint }) => (
          <StatCard key={title} sx={{ minH: "auto", p: { base: 3, md: 4 }, borderLeft: `4px solid ${color}`, bg: `linear-gradient(145deg, ${tint} 0%, rgba(255,255,255,.85) 88%)` }}>
            <Text fontSize="xs" fontWeight="700" color="gray.600">{title}</Text>
            <Text mt={1} fontSize={{ base: "xl", md: "2xl" }} fontWeight="800" color={color} lineHeight="1.1">{value}</Text>
            <Box position="absolute" right={3} top={3} color={color} opacity={0.22}><Icon size={22} /></Box>
          </StatCard>
        ))}
      </SimpleGrid>
      <InsightCard accentColor={colors.secondary} accentTint={colors.violetTint} sx={{ p: { base: 3, md: 4 }, mb: 4 }}>
        <Text fontSize="md" fontWeight="800" color={colors.textPrimary}>Backup activity</Text>
        <Text mt={1} mb={2} fontSize="sm" color={colors.textSecondary}>Backups created over the last seven days.</Text>
        <BarChart data={summary.activity} color={colors.secondary} />
      </InsightCard>
      <SimpleGrid columns={{ base: 1, md: 2 }} spacing={{ base: 3, md: 4 }} alignItems="stretch">
        <FormCard sx={{ ...cardSx, h: "100%" }}>
          <Box as="form" onSubmit={handleCreateBackup}>
            <VStack align="stretch" spacing={3}>
              <Box><Text fontSize="lg" fontWeight="700">Create a backup</Text><Text fontSize="sm" color="gray.600">Run a manual platform backup.</Text></Box>
              {createError && <Alert status="error" borderRadius="md"><AlertIcon />{createError}</Alert>}
              <SelectInput label="Backup scope" value={backupScope} onChange={(event) => setBackupScope(event.target.value)} isRequired>
                <option value="database">Database only</option>
                <option value="media">Media files only</option>
                <option value="full">Database and media</option>
              </SelectInput>
              <TextArea label="Notes (optional)" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={1000} rows={2} />
              <Button type="submit" colorScheme="teal" alignSelf="flex-start" isLoading={creating}>Create backup</Button>
              {createdBackup && (
                <Alert status="success" borderRadius="md"><AlertIcon /><Box>
                  <Text fontWeight="700">{createdBackup.file_name}</Text>
                  <Text fontSize="sm">Backup completed.</Text>
                  <Button mt={1} size="sm" variant="link" colorScheme="teal" onClick={() => navigate("/backups/history")}>Open backup history</Button>
                </Box></Alert>
              )}
            </VStack>
          </Box>
        </FormCard>

        <FormCard sx={{ ...cardSx, h: "100%" }}>
          <Box as="form" onSubmit={handleSaveSchedule}>
            <VStack align="stretch" spacing={3}>
              <Box><Text fontSize="lg" fontWeight="700">Automatic schedule</Text><Text fontSize="sm" color="gray.600">Set when recurring backups run.</Text></Box>
              {scheduleError && <Alert status="error" borderRadius="md"><AlertIcon />{scheduleError}</Alert>}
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
              <Button type="submit" colorScheme="teal" alignSelf="flex-start" isLoading={saving} isDisabled={loading}>{configured ? "Save schedule" : "Create schedule"}</Button>
            </VStack>
          </Box>
        </FormCard>
      </SimpleGrid>
    </Box>
  );
};

export default BackupOperations;
