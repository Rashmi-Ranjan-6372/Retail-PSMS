import { tableDate } from "../../../components/common/table/presentation";
import { RefreshButton } from "../../../components/common/buttons/UtilityButtons";
import ReportHeader from "../../../components/common/layout/ReportHeader";
import SavedFilters from "../../../components/common/workspace/SavedFilters";
import { useEffect, useState } from "react";
import {
  Alert,
  AlertIcon,
  Box,
  Button,
  Flex,
  SimpleGrid,
  Spinner,
  Text,
  useToast,
} from "@chakra-ui/react";
import { FaCalendarPlus, FaFileExport } from "react-icons/fa";
import {
  AppModal,
  ConfirmModal,
  DataTable,
  PageNavigation,
  Pagination,
  StatusBadge,
  TableLoader,
} from "../../../components/common";
import RecordActions from "./RecordActions";
import RecordFilters from "./RecordFilters";
import RecordStats from "./RecordStats";
import { colors } from "../../../styles/common/colors";
import { errorText } from "./errorText";

const defaults = { search: "", is_active: "" };
function display(row, key) {
  const value = key === "offer_type" ? row.typeLabel : row[key];
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return value === "" || value == null ? "—" : value;
}

function summary(rows) {
  const now = new Date();
  const active = rows.filter((row) => row.is_active).length;
  const added = rows.filter((row) => {
    const date = new Date(row.created_at);
    return (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth()
    );
  }).length;
  return { total: rows.length, active, inactive: rows.length - active, added };
}

function exportRows(section, rows, columns) {
  const cell = (value) => {
    const text = String(value).replaceAll('"', '""');
    return `"${/^\s*[=+@-]/.test(text) ? "'" : ""}${text}"`;
  };
  const lines = [
    [...Object.values(columns), "Status"],
    ...rows.map((row) => [
      ...Object.keys(columns).map((key) => display(row, key)),
      row.is_active ? "Active" : "Inactive",
    ]),
  ];
  const csv = lines.map((line) => line.map(cell).join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  link.download = section + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function Details({ item, row, onClose, DetailSection }) {
  return (
    <AppModal
      isOpen
      onClose={onClose}
      title={item.singular + " details"}
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <SimpleGrid columns={{ base: 1, sm: 2 }} gap={4}>
        {item.fields
          .filter((field) => !field.when || field.when(row))
          .map((field) => {
            const value =
              field.options?.find(([id]) => id === row[field.key])?.[1] ??
              display(row, field.source ? field.key + "_name" : field.key);
            return (
              <Box key={field.key} minW={0}>
                <Text fontSize="sm" color={colors.textSecondary}>
                  {field.label}
                </Text>
                {row[field.key] && item.renderers?.[field.key] ? (
                  item.renderers[field.key](row)
                ) : (
                  <Text fontWeight="600" overflowWrap="anywhere">
                    {value}
                  </Text>
                )}
              </Box>
            );
          })}
        <StatusBadge status={row.is_active ? "active" : "inactive"}>
          {row.is_active ? "Active" : "Inactive"}
        </StatusBadge>
      </SimpleGrid>
      {DetailSection && <DetailSection row={row} />}
    </AppModal>
  );
}

export default function RecordList({
  section,
  item,
  subtitle,
  icon,
  loadRows,
  changeActive,
  Editor,
  copyRecord,
  onView,
  DetailSection,
  canManage = () => true,
}) {
  const { title, singular, columns } = item;
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [filters, setFilters] = useState(defaults);
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editor, setEditor] = useState(null);
  const [details, setDetails] = useState(null);
  const [target, setTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    loadRows(signal)
      .then((data) => {
        if (!signal.aborted) setRows(data);
      })
      .catch((err) => {
        if (!signal.aborted) setError(errorText(err));
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [loadRows, version]);

  function refresh() {
    setError("");
    setLoading(true);
    setVersion((v) => v + 1);
  }

  function filter(changes) {
    setFilters((prev) => ({ ...prev, ...changes }));
    setPage(1);
  }

  function saved() {
    toast({
      status: "success",
      title: singular + (editor.id ? " updated" : " added"),
    });
    if (!editor.id) filter(defaults);
    setEditor(null);
    refresh();
  }

  async function changeStatus() {
    setSaving(true);
    try {
      await changeActive(target);
      toast({
        status: "success",
        title: singular + (target.is_active ? " deactivated" : " reactivated"),
      });
      refresh();
    } catch (err) {
      toast({ status: "error", title: errorText(err), isClosable: true });
    } finally {
      setTarget(null);
      setSaving(false);
    }
  }

  const needle = filters.search.trim().toLowerCase();
  const filtered = rows.filter(
    (row) =>
      (!filters.is_active || String(row.is_active) === filters.is_active) &&
      (!needle ||
        Object.keys(columns).some((key) =>
          String(display(row, key)).toLowerCase().includes(needle),
        )),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const action = target?.is_active ? "Deactivate" : "Reactivate";
  const tableColumns = Object.entries(columns).map(
    ([accessor, Header], index) => ({
      accessor,
      Header,
      secondaryOf: ["strength", "code", "phone", "mobile", "offer_type"].includes(accessor) ? "name" : undefined,
      Cell: (row) =>
        row[accessor] && item.renderers?.[accessor] ? (
          item.renderers[accessor](row)
        ) : (
          <Text
            maxW="24rem"
            noOfLines={2}
            title={String(display(row, accessor))}
            fontWeight={index === 0 ? "semibold" : "inherit"}
            color={index === 0 ? colors.textPrimary : "inherit"}
            fontSize="inherit"
          >
            {accessor.endsWith("_date") ? tableDate(display(row, accessor)) : display(row, accessor)}
          </Text>
        ),
    }),
  );
  tableColumns.push(
    {
      accessor: "is_active",
      Header: "Status",
      Cell: (row) => (
        <StatusBadge status={row.is_active ? "active" : "inactive"}>
          {row.is_active ? "Active" : "Inactive"}
        </StatusBadge>
      ),
    },
    {
      accessor: "actions",
      Header: "Actions",
      sortable: false,
      align: "right",
      Cell: (row) => (
        <RecordActions
          record={row}
          editLabel={"Edit " + singular.toLowerCase()}
          onView={row.deleted_at ? setDetails : (onView ?? setDetails)}
          onCopy={copyRecord && canManage(row) && row.is_active ? source => setEditor(copyRecord(source)) : undefined}
          onEdit={canManage(row) && row.is_active ? setEditor : undefined}
          onDeactivate={canManage(row) ? setTarget : undefined}
          onReactivate={canManage(row) ? setTarget : undefined}
        />
      ),
    },
  );

  return (
    <Box minW={0}>
      <PageNavigation />
      <ReportHeader title={title} subtitle={subtitle}>
        <Button
          leftIcon={<FaFileExport />}
          variant="outline"
          colorScheme="teal"
          isDisabled={loading || !filtered.length}
          onClick={() => exportRows(section, filtered, columns)}
        >
          Export CSV
        </Button>
        <RefreshButton onClick={refresh}
          isDisabled={loading}
          loading={loading && version > 0} />
      </ReportHeader>
      {error && (
        <Alert status="error" borderRadius="md" mb={5}>
          <AlertIcon />
          {error}
        </Alert>
      )}
      <RecordStats
        stats={summary(rows)}
        title={title}
        icon={icon}
        loading={loading && !rows.length}
        extra={{
          key: "added",
          label: "Added This Month",
          icon: FaCalendarPlus,
        }}
      />
      <RecordFilters
        title={title}
        createLabel={"Add " + singular}
        filters={filters}
        placeholder={"Search " + title.toLowerCase() + "…"}
        onFilterChange={filter}
        onReset={() => filter(defaults)}
        onCreate={() => setEditor({})}
      />
      <Flex
        role="status"
        align="center"
        gap={2}
        mb={3}
        fontSize="sm"
        color={colors.textSecondary}
      >
        {loading && <Spinner size="sm" color={colors.textAccent} />}
        {loading
          ? "Loading records…"
          : filtered.length +
            (filtered.length === 1 ? " record found" : " records found")}
      </Flex>
      {loading && !rows.length ? (
        <TableLoader rows={6} />
      ) : (
        <DataTable
          tools={<SavedFilters filters={filters} scope={section} apply={filter} />}
          columns={tableColumns}
          data={filtered}
          page={current}
          pageSize={pageSize}
          onSortChange={() => setPage(1)}
          emptyMessage={"No matching " + title.toLowerCase()}
        />
      )}
      <Pagination
        page={current}
        count={filtered.length}
        pageSize={pageSize}
        onChange={(next, size) => {
          setPage(next);
          setPageSize(size);
        }}
      />
      {details && (
        <Details
          DetailSection={DetailSection}
          item={item}
          row={details}
          onClose={() => setDetails(null)}
        />
      )}
      {editor && (
        <Editor
          section={section}
          row={editor}
          onClose={() => setEditor(null)}
          onSaved={saved}
        />
      )}
      {target && (
        <ConfirmModal
          isOpen
          title={action + " " + singular}
          confirmText={action}
          message={`${action} “${target.name || target.variant_name}”?`}
          onClose={() => !saving && setTarget(null)}
          onConfirm={changeStatus}
          isLoading={saving}
          isDestructive={target.is_active}
        />
      )}
    </Box>
  );
}
