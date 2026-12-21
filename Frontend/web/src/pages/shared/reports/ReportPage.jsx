import { useEffect, useState } from "react";
import { Box, Button, Flex, Select } from "@chakra-ui/react";
import { FaFileExport, FaPrint } from "react-icons/fa";
import {
  Alert, DataTable, RefreshButton, SummaryCards, PageHeader, PageNavigation, Pagination, StatusBadge, TableLoader, Text,
} from "../../../components/common";
import { spacing } from "../../../styles/common/spacing";
import { exportRows, filterRows, money } from "./metrics.js";
import ReportFilters from "./ReportFilters";
import { ReportChart } from "./ReportSummary";
import PrintReport from "./PrintReport";

const emptyFilters = { paymentMethod: "", branch: "", query: "", status: "", range: "", from: "", to: "" };

const badgeColors = {
  Active: "active", Inactive: "inactive", Success: "success", Failed: "danger", Deleted: "danger",
  Expired: "warning", Suspended: "warning", Pending: "warning",
};

function columnsFor(report, actions) {
  return Object.entries(report.columns).map(([accessor, Header]) => ({
    accessor, Header,
    Cell: row => {
      const value = row[accessor];
      const Cell = report.cells?.[accessor];
      if (Cell) return <Cell row={row} {...actions} />;
      if (accessor === "product_name" && value) return <strong>{value}</strong>;
      if (accessor === "status") return <StatusBadge status={badgeColors[value] ?? "info"}>{value}</StatusBadge>;
      if (value != null && (accessor === "amount" || report.currency?.includes(accessor))) return money(value);
      return value ?? "—";
    },
  }));
}

export default function ReportPage(props) {
  return <ReportContent key={props.selection} {...props} />;
}

function ReportContent({ report, title, initialSearch = "", loadReport, fallback = "/dashboard", children, selection, Action }) {
  const [filters, setFilters] = useState({ ...emptyFilters, query: initialSearch });
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({});
  const ready = !report.entity || Boolean(selection);
  const loading = ready && result.version !== version;
  const { rows = [], refreshed, settings, failed } = result;

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    loadReport(report, controller.signal, selection).then(data => {
      if (!controller.signal.aborted) setResult({ ...data, version });
    }).catch(() => {
      if (!controller.signal.aborted) setResult(previous => ({ ...previous, failed: true, version }));
    });
    return () => controller.abort();
  }, [report, version, ready, selection, loadReport]);

  const matches = filterRows(rows, filters);
  const actions = { disabled: loading || failed || result.actionDisabled, onSaved: () => setVersion(v => v + 1) };
  const stats = report.stats(matches);
  const statuses = [...new Set(rows.map(row => row.status))].sort();
  if (filters.status && !statuses.includes(filters.status)) statuses.push(filters.status);
  const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
  const update = changes => {
    setPage(1);
    setFilters(previous => ({ ...previous, ...changes }));
  };

  return (
    <Box minW={0}>
      <PageNavigation fallback={fallback} />
      <PageHeader title={title} subtitle={report.subtitle}>
        <Flex gap={2} sx={{ "& > button": { flexGrow: { base: 1, md: 0 } } }} wrap="wrap" justify={{ base: "flex-start", lg: "flex-end" }}>
          <Button leftIcon={<FaPrint />} variant="outline" colorScheme="teal"
            onClick={() => window.print()} isDisabled={!matches.length}>Print Report</Button>
          <Button leftIcon={<FaFileExport />} variant="outline" colorScheme="teal"
            onClick={() => exportRows(report, matches)} isDisabled={!matches.length}>Export CSV</Button>
          {ready && <RefreshButton loading={loading} onClick={() => setVersion(v => v + 1)}>
            {failed ? "Retry" : "Refresh"}
          </RefreshButton>}
        </Flex>
      </PageHeader>
      {typeof children === "function" ? children({ ...result, matches }) : children}
      {failed && !loading && <Alert status="error" mb={spacing.lg}>
        {refreshed ? "Refresh failed. Showing the last successful results." : "Could not load the report. Please retry."}
      </Alert>}
      {loading && !refreshed && <TableLoader rows={5} />}
      {refreshed && <>
        {settings && <Text mb={spacing.md}>Deployment language · {settings.language} · Time zone · {settings.timezone}</Text>}
        <SummaryCards stats={stats} />
        {!report.overall && (
          <ReportFilters report={report} filters={filters} statuses={statuses} branches={result.branches} update={update}
            reset={() => update(emptyFilters)}
            action={Action && <Action report={report} {...actions} />}
          />
        )}
        {report.columns.status && matches.length > 0 && <ReportChart rows={matches} label={report.columns.status} />}
        <Flex justify="space-between" gap={2} wrap="wrap" mb={3}>
          <Text variant="muted" role="status">{matches.length} of {rows.length} records found</Text>
          <Text variant="muted">Last refreshed {refreshed.toLocaleString()}</Text>
        </Flex>
        <DataTable columns={columnsFor(report, actions)} data={matches} emptyMessage={rows.length ? "No matching records. Try changing or resetting the filters." : "No records available"}
          page={Math.min(page, totalPages)} pageSize={pageSize} onSortChange={() => setPage(1)} />
        {matches.length > 10 && (
          <Flex mt={3} align="center" justify="space-between" wrap="wrap" gap={3}>
            <Select aria-label="Rows per page" size="sm" w="auto" value={pageSize}
              onChange={event => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}>
              {[10, 25, 50].map(size => <option key={size} value={size}>{size} per page</option>)}
            </Select>
            {totalPages > 1 && <Pagination page={Math.min(page, totalPages)} totalPages={totalPages} onPageChange={setPage} />}
          </Flex>
        )}
        <PrintReport title={title} report={report} filters={filters} stats={stats} rows={matches}
          settings={settings} refreshed={refreshed} />
      </>}
    </Box>
  );
}
