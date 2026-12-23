import { localDay } from "../../../utils/reporting";
import PageNavigation from "../../../components/common/layout/PageNavigation";
import { useCallback, useEffect, useState } from "react";
import {
  Alert, AlertIcon, Badge, Box, Button, Checkbox, FormControl, FormHelperText,
  IconButton, Menu, MenuButton, MenuItem, MenuList, Portal,
  HStack, SimpleGrid, Spinner, Stack, Text, useToast,
} from "@chakra-ui/react";

import { FaEdit, FaEllipsisV, FaGlobe, FaLock, FaTrashAlt } from "react-icons/fa";
import { colors } from "../../../styles/common/colors";
import navbarStyles from "../../../styles/components/layout/navbar";
import { tableActionButton } from "../../../styles/components/buttons/iconButton";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { TextArea, TextInput } from "../../../components/common/inputs";
import FormCard from "../../../components/common/cards/FormCard";
import PageHeader from "../../../components/common/layout/PageHeader";
import AppModal from "../../../components/common/modal/AppModal";
import ConfirmModal from "../../../components/common/modal/ConfirmModal";
import { DataTable } from "../../../components/common/table";

const emptyYear = { name: "", start_date: "", end_date: "", remarks: "", is_active: false };
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" });

function formatDate(value) {
  return dateFormat.format(new Date(`${value}T00:00:00Z`));
}

function getError(error, fallback) {
  const data = error.response?.data;
  if (!data || typeof data !== "object") return fallback;
  if (typeof data.detail === "string") return data.detail;
  if (typeof data.message === "string") return data.message;
  return Object.values(data).flat().filter((value) => typeof value === "string").join(" ") || fallback;
}

export default function FinancialYears() {
  const toast = useToast();
  const [years, setYears] = useState([]);
  const [scope, setScope] = useState(null);
  const [effectiveYearId, setEffectiveYearId] = useState(null);
  const [nextYear, setNextYear] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [formError, setFormError] = useState("");
  const [editor, setEditor] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback((signal) => (
    api.get(ENDPOINTS.FINANCIAL_YEARS, { signal })
      .then(({ data }) => {
        if (signal?.aborted) return;
        setYears(data.data);
        setScope(data.scope);
        setEffectiveYearId(data.effective_year_id);
        setNextYear(data.next_year);
      })
      .catch((error) => {
        if (!signal?.aborted) setPageError(getError(error, "Could not load financial years."));
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      })
  ), []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  function reload() {
    setLoading(true);
    setPageError("");
    return load();
  }

  function openEditor(year, defaults = null) {
    setFormError("");
    setEditor({
      year,
      fields: year ? {
        name: year.name,
        start_date: year.start_date,
        end_date: year.end_date,
        remarks: year.remarks ?? "",
        is_active: year.is_active,
      } : { ...emptyYear, ...defaults },
    });
  }

  function changeField({ target: { name, value, type, checked } }) {
    setEditor((current) => ({
      ...current,
      fields: { ...current.fields, [name]: type === "checkbox" ? checked : value },
    }));
  }

  async function save(event) {
    event.preventDefault();
    const { year, fields } = editor;
    if (fields.end_date <= fields.start_date) {
      setFormError("End date must be after the start date.");
      return;
    }

    const payload = { ...fields, name: fields.name.trim(), remarks: fields.remarks.trim() || null };
    if (!payload.name) {
      setFormError("Enter a financial year name.");
      return;
    }
    if (year) {
      for (const [field, value] of Object.entries(payload)) {
        if (year[field] === value) delete payload[field];
      }
    }

    setBusy(true);
    setFormError("");
    try {
      const { data } = year
        ? await api.put(ENDPOINTS.FINANCIAL_YEAR(year.id), payload)
        : await api.post(ENDPOINTS.FINANCIAL_YEARS, payload);
      setEditor(null);
      toast({ title: data.message, status: "success" });
      await reload();
    } catch (error) {
      setFormError(getError(error, "Could not save the financial year."));
    } finally {
      setBusy(false);
    }
  }

  async function confirmAction() {
    setBusy(true);
    try {
      const endpoint = ENDPOINTS.FINANCIAL_YEAR(pendingAction.id);
      if (pendingAction.applyAll) await api.post(endpoint + "apply-all/");
      else if (pendingAction.close) await api.post(endpoint + "close/");
      else await api.delete(endpoint);
      setPendingAction(null);
      const title = pendingAction.applyAll ? "Financial year applied to all branches"
        : pendingAction.close ? "Financial year closed" : "Financial year deleted";
      toast({ title, status: "success" });
      await reload();
    } catch (error) {
      toast({ title: getError(error, "Could not complete this action."), status: "error" });
    } finally {
      setBusy(false);
    }
  }

  const scopeLabel = scope?.branch_name || "Retailer-wide";
  const effectiveYear = years.find((year) => year.id === effectiveYearId);
  const inheritedYear = effectiveYear && scope?.branch_id != null && effectiveYear.branch == null;
  const columns = [
    { Header: "Financial year", accessor: "name" },
    { Header: "Start date", accessor: "start_date", Cell: (year) => formatDate(year.start_date) },
    { Header: "End date", accessor: "end_date", Cell: (year) => formatDate(year.end_date) },
    {
      Header: "Scope", accessor: "branch_name",
      Cell: (year) => year.branch_name || "Retailer-wide",
    },
    {
      Header: "Status", accessor: "is_active",
      Cell: (year) => (
        <Badge colorScheme={year.id === effectiveYearId ? "teal" : year.is_active ? "green" : "gray"}>
          {year.closed_at ? "Closed" : year.id === effectiveYearId ? "In use" : year.is_active ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    { Header: "Remarks", accessor: "remarks", Cell: (year) => year.remarks || "—" },
    {
      Header: "Actions", accessor: "actions", sortable: false,
      Cell: (year) => !year.closed_at && year.branch === scope?.branch_id ? (
        <Menu placement="bottom-end">
          <MenuButton as={IconButton} icon={<FaEllipsisV />} aria-label={`Actions for ${year.name}`}
            sx={{ ...tableActionButton, color: colors.textSecondary }} />
          <Portal>
            <MenuList sx={{ ...navbarStyles.menuList, minW: "200px", p: 2 }} zIndex="dropdown">
              <MenuItem icon={<FaEdit />} sx={navbarStyles.menuItem} onClick={() => openEditor(year)}>
                Edit
              </MenuItem>
              {scope.can_apply_all && (
                <MenuItem icon={<FaGlobe />} sx={navbarStyles.menuItem}
                  onClick={() => setPendingAction({ ...year, applyAll: true })}>
                  Apply to all branches
                </MenuItem>
              )}
              {year.end_date < localDay(new Date()) && (
                <MenuItem icon={<FaLock />} sx={navbarStyles.menuItem}
                  onClick={() => setPendingAction({ ...year, close: true })}>
                  Close year
                </MenuItem>
              )}
              <MenuItem icon={<FaTrashAlt />} sx={navbarStyles.menuItem} color={colors.textDanger}
                onClick={() => setPendingAction(year)}>
                Delete
              </MenuItem>
            </MenuList>
          </Portal>
        </Menu>
      ) : <Text fontSize="xs">View only</Text>,
    },
  ];

  return (
    <Box>
      <PageNavigation />
      <PageHeader title="Financial Years" mb={3} subtitle={scope ? `Managing ${scopeLabel}` : undefined}
        actions={
          <HStack spacing={2} flexWrap="wrap">
            <Button size="sm" variant="outline" onClick={() => openEditor(null)}
              isDisabled={!scope || loading || busy}>
              Add financial year
            </Button>
            {nextYear && (
              <Button size="sm" onClick={() => openEditor(null, nextYear)} isDisabled={loading || busy}>
                Create next year
              </Button>
            )}
          </HStack>
        }
      />
      <Stack spacing={3}>
        {pageError && (
          <Alert status="error" gap={2}>
            <AlertIcon />
            <Text flex={1}>{pageError}</Text>
            <Button size="sm" variant="outline" onClick={reload}>Retry</Button>
          </Alert>
        )}
        {loading && <Spinner size="sm" aria-label="Loading financial years" />}
        {scope && (
          <FormCard sx={{ p: 3 }}>
            <Text fontSize="sm" fontWeight="semibold">Financial year in use</Text>
            {effectiveYear ? (
              <HStack spacing={2} flexWrap="wrap" mt={1}>
                <Text fontWeight="semibold">{effectiveYear.name}</Text>
                <Text fontSize="sm">{formatDate(effectiveYear.start_date)} – {formatDate(effectiveYear.end_date)}</Text>
                {inheritedYear && <Badge colorScheme="teal">Using retailer-wide year</Badge>}
              </HStack>
            ) : (
              <Text fontSize="sm" mt={1}>No active financial year is configured for this scope.</Text>
            )}
          </FormCard>
        )}
        {scope && <DataTable columns={columns} data={years} emptyMessage="No financial years yet." />}
      </Stack>

      {editor && (
        <AppModal isOpen onClose={() => !busy && setEditor(null)}
          title={editor.year ? "Edit financial year" : "Add financial year"}
          footer={(
            <HStack spacing={2}>
              <Button variant="outline" onClick={() => setEditor(null)} isDisabled={busy}>Cancel</Button>
              <Button type="submit" form="financial-year-form" isLoading={busy}>
                {editor.fields.apply_all ? "Save and apply to all branches" : "Save financial year"}
              </Button>
            </HStack>
          )}
        >
          <Stack as="form" id="financial-year-form" onSubmit={save} spacing={4}>
            {formError && <Alert status="error"><AlertIcon />{formError}</Alert>}
            <TextInput label="Name" name="name" value={editor.fields.name} maxLength={50} isRequired
              placeholder="2026–2027" onChange={changeField} isDisabled={busy} />
            <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={3}>
              <TextInput label="Start date" name="start_date" type="date" value={editor.fields.start_date}
                onChange={changeField} isDisabled={busy} isRequired />
              <TextInput label="End date" name="end_date" type="date" value={editor.fields.end_date}
                onChange={changeField} isDisabled={busy} isRequired />
            </SimpleGrid>
            <TextArea label="Remarks" name="remarks" value={editor.fields.remarks}
              onChange={changeField} isDisabled={busy} rows={2} />
            <FormControl>
              <Checkbox name="is_active" isChecked={editor.fields.is_active || Boolean(editor.fields.apply_all)}
                onChange={changeField} isDisabled={busy || editor.fields.apply_all}>
                Set as active
              </Checkbox>
              <FormHelperText>{scope?.can_apply_all
                ? "Sets the default for branches without their own active year."
                : "Activating this year replaces the current branch selection."}</FormHelperText>
            </FormControl>
            {!editor.year && scope?.can_apply_all && (
              <FormControl>
                <Checkbox name="apply_all" isChecked={Boolean(editor.fields.apply_all)}
                  onChange={changeField} isDisabled={busy}>
                  Apply to all branches
                </Checkbox>
                <FormHelperText>
                  Activates this year for every branch and replaces existing branch selections. Previous years are kept.
                </FormHelperText>
              </FormControl>
            )}
          </Stack>
        </AppModal>
      )}
      {pendingAction?.applyAll && (
        <ConfirmModal isOpen title="Apply to all branches" confirmText="Apply to all branches"
          isLoading={busy} onClose={() => !busy && setPendingAction(null)} onConfirm={confirmAction}
          message={`Use “${pendingAction.name}” as the active year for every branch? This replaces branch-specific selections and keeps all financial year records. Branch admins can choose another year later.`}
        />
      )}
      {pendingAction && !pendingAction.applyAll && (
        <ConfirmModal isOpen title={pendingAction.close ? "Close financial year" : "Delete financial year"} confirmText={pendingAction.close ? "Close year" : "Delete"} isDestructive
          isLoading={busy} onClose={() => !busy && setPendingAction(null)} onConfirm={confirmAction}
          message={pendingAction.close
            ? `Permanently lock “${pendingAction.name}” for ${scopeLabel}? Transactions in this year will become read-only. You can still view its reports.`
            : `Delete “${pendingAction.name}”?${pendingAction.is_active ? " This scope will have no active financial year." : ""}`}
        />
      )}
    </Box>
  );
}
