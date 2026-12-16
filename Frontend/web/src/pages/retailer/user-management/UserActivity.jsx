import { useEffect, useState } from "react";
import { Alert, Box, Button, Flex, Text, useToast } from "@chakra-ui/react";
import { FaRedo, FaUsers } from "react-icons/fa";
import { ConfirmModal, DataTable, PageHeader, PageNavigation, Pagination, StatusBadge, TableLoader } from "../../../components/common";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import RecordFilters from "../../shared/records/RecordFilters";
import RecordStats from "../../shared/records/RecordStats";
import { errorText } from "../../shared/records/errorText";
import { userMenu } from "./menu";

const sections = {
  "user-sessions": {
    endpoint: ENDPOINTS.USER_SESSIONS,
    options: { true: "Active", false: "Ended" },
    columns: { created_at: "Started", last_activity: "Last activity", is_active: "Status", revoked_at: "Ended", actions: "Actions" },
  },
  "login-logs": {
    endpoint: ENDPOINTS.USER_LOGIN_LOGS,
    options: { success: "Successful", failed: "Failed" },
    columns: { login_time: "Login attempt", status: "Result", logout_time: "Logout" },
  },
  "audit-logs": {
    endpoint: ENDPOINTS.USER_AUDIT_LOGS,
    options: { create: "Created", update: "Updated", delete: "Deleted", login: "Login", logout: "Logout", view: "Viewed" },
    columns: { timestamp: "Time", action: "Action", model_name: "Resource", object_id: "Record ID", description: "Description" },
  },
};
const dates = new Set(["created_at", "last_activity", "revoked_at", "login_time", "logout_time", "timestamp"]);
const defaults = { search: "", is_active: "", page: 1 };

export default function UserActivity({ section }) {
  const { label, icon } = userMenu.find(entry => entry.id === section);
  const { endpoint, options, columns } = sections[section];
  const [filters, setFilters] = useState(defaults);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [target, setTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const refresh = () => setVersion(value => value + 1);
  const loading = result?.filters !== filters || result?.version !== version;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      try {
        const params = { page: filters.page, search: filters.search, status: filters.is_active };
        const { data } = await api.get(endpoint, { signal, params });
        if (!signal.aborted) {
          setResult({ ...data, filters, version });
          setError("");
        }
      } catch (err) {
        if (!signal.aborted) {
          setError(errorText(err));
          setResult({ filters, version, data: [], count: 0 });
        }
      }
    }, filters.search ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [endpoint, filters, version]);

  async function endSessions() {
    setSaving(true);
    try {
      await api.post(ENDPOINTS.END_USER_SESSIONS(target.user_id));
      toast({ status: "success", title: "Sessions ended for " + target.username });
      refresh();
    } catch (err) {
      toast({ status: "error", title: errorText(err) });
    } finally {
      setTarget(null);
      setSaving(false);
    }
  }

  function cell(row, key) {
    if (key === "actions") {
      return row.is_active && row.role !== "superadmin"
        ? <Button size="sm" colorScheme="red" variant="outline" onClick={() => setTarget(row)}>End all sessions</Button>
        : "—";
    }
    const value = row[key];
    if (value == null || value === "") return "—";
    if (dates.has(key)) return new Date(value).toLocaleString();
    if (key === "is_active" || key === "status") {
      return <StatusBadge status={value === true || value === "success" ? "active" : "inactive"}>{options[value]}</StatusBadge>;
    }
    if (key === "action") return options[value] || value;
    return <Text maxW="24rem" whiteSpace="normal" overflowWrap="anywhere">{value}</Text>;
  }

  const headers = { username: "Username", branch_name: "Branch", ip_address: "IP address", ...columns };
  const table = Object.entries(headers).map(([accessor, Header]) => ({
    accessor, Header, sortable: false, Cell: row => cell(row, accessor),
  }));
  const [active, inactive] = Object.values(options);
  const stats = result?.stats;
  return (
    <Box minW={0}>
      <PageNavigation />
      <PageHeader title={label} subtitle="Activity across your branches, newest first.">
        <Button variant="outline" colorScheme="teal" leftIcon={<FaRedo />} onClick={refresh} isLoading={loading}>Refresh</Button>
      </PageHeader>
      {error && <Alert status="error" mb={4}>{error}</Alert>}
      <RecordStats title={label} icon={icon} loading={!result} labels={{ active, inactive }}
        stats={{ ...stats, active: stats?.first, inactive: stats?.second }} extra={{ key: "users", label: "Unique Users", icon: FaUsers }} />
      <RecordFilters title={label} filters={filters} placeholder="Search username or branch…"
        filterLabel={section === "audit-logs" ? "Action" : "Status"}
        options={[{ value: "", label: "All " + label }, ...Object.entries(options).map(([value, label]) => ({ value, label }))]}
        onFilterChange={changes => setFilters(prev => ({ ...prev, ...changes, page: 1 }))}
        onReset={() => setFilters(defaults)} />
      {loading ? <TableLoader rows={5} /> : !error && <>
        <Text mb={3} fontSize="sm" role="status">{result.count} {result.count === 1 ? "record" : "records"} found</Text>
        <DataTable columns={table} data={result.data} emptyMessage={"No matching " + label.toLowerCase()} />
        {result.pages > 1 && <Flex mt={4} justify="end">
          <Pagination page={result.page} totalPages={result.pages} onPageChange={page => setFilters({ ...filters, page })} />
        </Flex>}
      </>}
      {target && <ConfirmModal isOpen title="End all sessions" confirmText="End all sessions" isDestructive
        message={`Sign ${target.username} out on all devices?`} isLoading={saving}
        onClose={() => !saving && setTarget(null)} onConfirm={endSessions} />}
    </Box>
  );
}
