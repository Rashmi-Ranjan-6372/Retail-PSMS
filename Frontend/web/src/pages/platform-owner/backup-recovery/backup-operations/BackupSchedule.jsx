import { useEffect, useState } from "react";
import { Alert, AlertIcon, Box, Button, FormControl, FormLabel, SimpleGrid, Switch, Text, VStack, useToast } from "@chakra-ui/react";
import PageHeader from "../../../../components/common/layout/PageHeader";
import FormCard from "../../../../components/common/cards/FormCard";
import { SelectInput, TextInput } from "../../../../components/common/inputs";
import { getApiErrorMessage, getBackupSchedule, saveBackupSchedule } from "../shared/backupApi";

const defaultSchedule = {
  frequency: "daily",
  backup_scope: "full",
  backup_time: "02:00",
  is_active: true,
};

const normalizeChoice = (value, fallback) => {
  const normalized = String(value ?? fallback).trim().replace(/^['"]|['"]$/g, "").toLowerCase();
  return normalized || fallback;
};

const BackupSchedule = () => {
  const toast = useToast();
  const [schedule, setSchedule] = useState(defaultSchedule);
  const [configured, setConfigured] = useState(false);
  const [lastRunAt, setLastRunAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    getBackupSchedule()
      .then((response) => {
        if (!isCurrent) return;
        const data = response.data?.data;
        setSchedule({
          frequency: normalizeChoice(data.frequency, defaultSchedule.frequency),
          backup_scope: normalizeChoice(data.backup_scope, defaultSchedule.backup_scope),
          backup_time: data.backup_time?.slice(0, 5) || "02:00",
          is_active: data.is_active,
        });
        setLastRunAt(data.last_run_at);
        setConfigured(true);
      })
      .catch((requestError) => {
        if (!isCurrent) return;
        if (requestError.response?.status === 404) {
          setSchedule(defaultSchedule);
          setLastRunAt(null);
          setConfigured(false);
        } else {
          setError(getApiErrorMessage(requestError, "Unable to load the backup schedule."));
        }
      })
      .finally(() => { if (isCurrent) setLoading(false); });
    return () => { isCurrent = false; };
  }, []);

  const updateField = (field, value) => setSchedule((current) => ({ ...current, [field]: value }));

  const saveSchedule = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    const backupTime = schedule.backup_time.length === 5
      ? `${schedule.backup_time}:00`
      : schedule.backup_time;
    try {
      const response = await saveBackupSchedule({
        ...schedule,
        frequency: normalizeChoice(schedule.frequency, defaultSchedule.frequency),
        backup_scope: normalizeChoice(schedule.backup_scope, defaultSchedule.backup_scope),
        backup_time: backupTime,
      });
      const data = response.data?.data;
      setSchedule({
        frequency: data.frequency,
        backup_scope: data.backup_scope,
        backup_time: data.backup_time?.slice(0, 5) || schedule.backup_time,
        is_active: data.is_active,
      });
      setLastRunAt(data.last_run_at);
      setConfigured(true);
      toast({ title: "Backup schedule saved", description: response.data?.message, status: "success", duration: 3500, isClosable: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to save the backup schedule."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box>
      <PageHeader title="Backup Schedule" subtitle="Configure the global automatic platform backup schedule." mb={5} />
      <FormCard sx={{ w: "100%", p: { base: 5, md: 7 } }}>
        <Box as="form" onSubmit={saveSchedule}>
          <VStack align="stretch" spacing={5}>
            {error && <Alert status="error" borderRadius="md"><AlertIcon />{error}</Alert>}
            {!configured && !loading && !error && <Alert status="info" borderRadius="md"><AlertIcon />No schedule exists yet. Set the options below to create one.</Alert>}
            <SimpleGrid columns={{ base: 1, md: 2 }} spacing={5} alignItems="start">
              <SelectInput label="Frequency" value={schedule.frequency} onChange={(event) => updateField("frequency", event.target.value)} isRequired>
                <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
              </SelectInput>
              <SelectInput label="Backup scope" value={schedule.backup_scope} onChange={(event) => updateField("backup_scope", event.target.value)} isRequired>
                <option value="database">Database only</option><option value="media">Media files only</option><option value="full">Database and media</option>
              </SelectInput>
              <TextInput
                label="Backup time (server time)"
                type="time"
                value={schedule.backup_time}
                onChange={(event) => updateField("backup_time", event.target.value)}
                isRequired
              />
            </SimpleGrid>
            <FormControl display="flex" alignItems="center">
              <FormLabel mb="0">Schedule active</FormLabel>
              <Switch isChecked={schedule.is_active} onChange={(event) => updateField("is_active", event.target.checked)} />
            </FormControl>
            {configured && <Text fontSize="sm" color="gray.600">Last run: {lastRunAt ? new Date(lastRunAt).toLocaleString("en-IN") : "Not run yet"}</Text>}
            <Button type="submit" colorScheme="teal" alignSelf="flex-start" isLoading={saving} isDisabled={loading}>
              {configured ? "Save schedule" : "Create schedule"}
            </Button>
          </VStack>
        </Box>
      </FormCard>
    </Box>
  );
};

export default BackupSchedule;
