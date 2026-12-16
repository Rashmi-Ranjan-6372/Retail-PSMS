import { FaDatabase, FaHistory, FaClock, FaUndo, FaEye } from "react-icons/fa";
import BackupStats from "../../shared/settings/BackupStats";
import { colors } from "../../../styles/common/colors";
import BackupActivity from "../../shared/settings/BackupActivity";
import { useEffect, useState } from "react";
import { Badge, Box, Flex, Spinner, Stack, Text, useToast } from "@chakra-ui/react";
import { useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import { AppModal, ConfirmModal, DataTable, SelectInput } from "../../../components/common";
import { BackupActions, BackupForm, BackupGrid, BackupHeader, RestorePanel } from "../../shared/settings/BackupLayout";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { errorText } from "../../shared/records/errorText";
import { backupMenu } from "./menu";

const labels = {
  currency: "Currency", timezone: "Time zone", low_stock_limit: "Low stock threshold",
  enable_gst: "GST", enable_barcode: "Barcode scanning", enable_expiry_alert: "Expiry alerts",
  enable_loose_sale: "Loose sales", enable_negative_stock: "Negative stock",
};

function Preview({ values }) {
  return <Stack spacing={2}>
    {Object.entries(labels).map(([key, label]) => {
      const value = values[key];
      return <Flex key={key} justify="space-between" gap={2} wrap="wrap">
        <Text>{label}</Text><Text fontWeight="bold">{typeof value === "boolean" ? (value ? "On" : "Off") : value}</Text>
      </Flex>;
    })}
  </Stack>;
}

const paths = Object.fromEntries(backupMenu.map(item => [item.id, item.path]));
const formatDate = value => new Date(value).toLocaleString("en-IN");

function BackupOperations({ rows, onCreated }) {
  const toast = useToast();
  const [settings, setSettings] = useState(null);
  const [schedule, setSchedule] = useState(null);
  const [frequency, setFrequency] = useState("off");
  const [busy, setBusy] = useState("");
  const [errors, setErrors] = useState({});
  const scheduleUrl = ENDPOINTS.SETTINGS_BACKUP_SCHEDULE;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    function load(key, url, apply) {
      api.get(url, { signal }).then(({ data }) => {
        if (!signal.aborted) apply(data);
      }).catch(err => {
        if (!signal.aborted) setErrors(prev => ({ ...prev, [key]: errorText(err) }));
      });
    }
    load("create", ENDPOINTS.GENERAL_SETTINGS, data => setSettings(data.data));
    load("schedule", scheduleUrl, data => {
      setSchedule(data);
      setFrequency(data.frequency);
    });
    return () => controller.abort();
  }, [scheduleUrl]);

  async function save(key) {
    if (busy) return;
    setBusy(key);
    setErrors(prev => ({ ...prev, [key]: "" }));
    try {
      if (key === "schedule") {
        const { data } = await api.put(scheduleUrl, { frequency });
        setSchedule(data);
      } else {
        await api.post(ENDPOINTS.SETTINGS_BACKUPS);
        onCreated();
      }
      toast({ status: "success", title: key === "schedule" ? "Schedule saved" : "Settings backup created" });
    } catch (err) {
      setErrors(prev => ({ ...prev, [key]: errorText(err) }));
    } finally {
      setBusy("");
    }
  }

  const count = source => rows?.filter(row => row.source === source).length ?? "—";
  const createCard = (
    <BackupForm key="create" title="Create a backup" description="Save regional, GST and system preferences for all branches."
      error={errors.create} onSubmit={() => save("create")} loading={busy === "create"}
      disabled={!!busy || !settings} action="Create backup">
        <Text fontSize="sm">The latest 30 snapshots are kept. They exclude the logo, email configuration, financial years and business records.</Text>
        {settings && <details><summary style={{ cursor: "pointer" }}>Current settings</summary><Preview values={settings} /></details>}
    </BackupForm>
  );
  const scheduleCard = (
    <BackupForm key="schedule" title="Automatic schedule" description="Set when recurring settings backups run."
      error={errors.schedule} onSubmit={() => save("schedule")} loading={busy === "schedule"}
      disabled={!!busy || !schedule || schedule.frequency === frequency} action="Save schedule">
        <SelectInput label="Frequency" value={frequency} isDisabled={!schedule || !!busy} onChange={event => setFrequency(event.target.value)}>
          <option value="off">Off</option><option value="daily">Every 24 hours</option><option value="weekly">Every 7 days</option>
        </SelectInput>
        {schedule && <Text fontSize="sm" color={colors.textSecondary}>{schedule.next_run
          ? "Next scheduled backup · " + formatDate(schedule.next_run) : "Automatic backups are off."}</Text>}
    </BackupForm>
  );
  return <>
    <BackupStats cards={[
      { title: "Total backups", value: rows?.length ?? "—", icon: FaDatabase },
      { title: "Manual", value: count("Manual"), icon: FaHistory },
      { title: "Scheduled", value: count("Scheduled"), icon: FaClock },
      { title: "Schedule", value: !schedule ? "—" : schedule.frequency === "off" ? "Paused" : "Active", icon: FaUndo },
    ]} />
    {rows && <BackupActivity backupHistory={rows} description="Saved snapshots from the last seven days, up to the latest 30 backups." />}
    <BackupGrid>
      {createCard}
      {scheduleCard}
    </BackupGrid>
  </>;
}

export default function SettingsBackups({ section }) {
  const navigate = useNavigate();
  const { branding } = useOutletContext();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const restore = section === "restore-backup";
  const operations = section === "backup-operations";
  const [rows, setRows] = useState(null);
  const [preview, setPreview] = useState(null);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const selected = rows?.find(row => String(row.id) === params.get("backup_id"));
  function reload() {
    setRows(null);
    setError("");
    setVersion(v => v + 1);
  }
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api.get(ENDPOINTS.SETTINGS_BACKUPS, { signal }).then(({ data }) => {
      if (!signal.aborted) setRows(data.data);
    }).catch(err => {
      if (!signal.aborted) setError(errorText(err));
    });
    return () => controller.abort();
  }, [version]);

  async function applyRestore() {
    if (busy) return;
    setBusy(true);
    try {
      const { data } = await api.post(ENDPOINTS.RESTORE_SETTINGS(target.id));
      branding.setTimezone(data.data.timezone);
      setParams({}, { replace: true });
      reload();
      toast({ status: "success", title: "Settings restored" });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setTarget(null);
      setBusy(false);
    }
  }

  const columns = [
    { Header: "Created", accessor: "created_at", Cell: row => formatDate(row.created_at) },
    { Header: "Backup", accessor: "id", Cell: row => <Text fontWeight="600">Snapshot #{row.id}</Text> },
    { Header: "Type", accessor: "source" },
    { Header: "Scope", accessor: "scope", sortable: false, Cell: () => "Retailer settings" },
    { Header: "Status", accessor: "status", sortable: false, Cell: () => <Badge colorScheme="green">Saved</Badge> },
    { Header: "Actions", accessor: "actions", sortable: false, align: "right", Cell: row => (
      <BackupActions name={`snapshot #${row.id}`} actions={[
        { label: "View settings", icon: <FaEye />, onClick: () => setPreview(row) },
        ...(!restore ? [{ label: "Restore", icon: <FaUndo />,
          onClick: () => navigate(paths["restore-backup"] + "?backup_id=" + row.id) }] : []),
      ]} />
    ) },
  ];
  return <Box>
    <BackupHeader title={backupMenu.find(item => item.id === section).label}
      subtitle={branding.name + " · Settings backups"} error={error}
      fallback={restore ? paths["backup-history"] : operations ? "/dashboard" : paths["backup-operations"]}
      historyPath={operations ? paths["backup-history"] : undefined}
      onRefresh={!operations && !restore ? reload : undefined} loading={!rows && !error} />
    {operations && !rows && !error && <Spinner size="sm" />}
    {operations ? <BackupOperations rows={rows} onCreated={reload} /> : <>
      {restore && <RestorePanel selected={selected} loading={!rows && !error} restoring={busy}
        onConfirm={() => setTarget(selected)}
        warning="Restoring replaces regional, GST and system preferences across all branches. Your current settings are backed up first.">
            <SelectInput label="Settings backup" placeholder="Select a backup" value={selected?.id ?? ""}
              isDisabled={!rows?.length || busy} onChange={event => setParams(event.target.value ? { backup_id: event.target.value } : {}, { replace: true })}>
              {rows?.map(row => <option key={row.id} value={row.id}>#{row.id} · {row.source} · {formatDate(row.created_at)}</option>)}
            </SelectInput>
      </RestorePanel>}
      {rows && <DataTable columns={columns} data={rows} emptyMessage="No settings backups yet." />}
    </>}
    {preview && <AppModal isOpen title={"Snapshot #" + preview.id} onClose={() => setPreview(null)}>
      <Preview values={preview.values} />
    </AppModal>}
    {target && <ConfirmModal isOpen title="Restore settings" confirmText="Restore" isDestructive
      message={`Replace settings for all branches with the snapshot from ${formatDate(target.created_at)}?`}
      onConfirm={applyRestore} isLoading={busy} onClose={() => !busy && setTarget(null)} />}
  </Box>;
}
