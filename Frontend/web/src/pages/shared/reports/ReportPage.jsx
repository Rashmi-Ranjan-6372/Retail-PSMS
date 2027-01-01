import { reportColumns } from "./reportColumns";
import { colors } from "../../../styles/common/colors";
import { tableDate } from "../../../components/common/table/presentation";
import MatchText from "../../../components/common/search/MatchText";
import ReportHeader from "../../../components/common/layout/ReportHeader";
import { restoreReportFilters } from "../../../utils/reporting";
import SavedFilters from "../../../components/common/workspace/SavedFilters";
import { Fragment, useEffect, useState } from "react";
import { Box, Button, Flex } from "@chakra-ui/react";
import ReceiptPrintButton from "../../../components/common/buttons/ReceiptPrintButton";
import { FaFileExport } from "react-icons/fa";
import {
  Alert,
  DataTable,
  RefreshButton,
  SummaryCards,
  PageNavigation,
  Pagination,
  StatusBadge,
  TableLoader,
  Text,
} from "../../../components/common";
import { spacing } from "../../../styles/common/spacing";
import { exportRows, filterRows, money } from "./metrics.js";
import ReportFilters from "./ReportFilters";
import { ReportChart } from "./ReportSummary";
import PrintReport from "./PrintReport";

const emptyFilters = {
  paymentMethod: "",
  branch: "",
  query: "",
  status: "",
  range: "",
  from: "",
  to: "",
};

const badgeColors = {
  Available: "success",
  "Out of stock": "danger",
  Active: "active",
  Inactive: "inactive",
  Success: "success",
  Failed: "danger",
  Deleted: "danger",
  Expired: "danger",
  "Low stock": "warning",
  Suspended: "warning",
  Pending: "warning",
  Paid: "success", Received: "success", Posted: "success", Completed: "success",
  Approved: "success", Unpaid: "danger", Rejected: "danger", Cancelled: "inactive",
  Partial: "warning", "Partially Paid": "warning", "Pending Approval": "warning",
  "Stock in": "success", "Stock out": "warning", Damaged: "danger",
};

function columnsFor(report, actions, query) {
  return reportColumns(report.columns).map(({ accessor, Header, secondaryOf }) => ({
    accessor, Header, secondaryOf,
    align: report.numericColumns?.includes(accessor) || report.currency?.includes(accessor)
      ? "right" : undefined,
    Cell: (row) => {
      const value = row[accessor];
      const Cell = report.cells?.[accessor];
      if (Cell) return <Cell row={row} {...actions} />;
      if (accessor === "product_name" && value) return <strong><MatchText query={query}>{value}</MatchText></strong>;
      if (accessor === "status")
        return (
          <StatusBadge
            status={
              report.statusColors?.[value] ?? badgeColors[value] ?? "info"
            }
          >
            {value}
          </StatusBadge>
        );
      if (
        value != null &&
        (accessor === "amount" || report.currency?.includes(accessor))
      ) {
        const balance = ["remaining_amount", "due_amount", "outstanding"].includes(accessor);
        let color = colors.textPrimary;
        if (balance) color = Number(value) > 0 ? colors.textWarningDark : colors.textLight;
        if (accessor === "paid_amount" && Number(value) > 0) color = colors.textSuccess;
        return <Box as="span" fontWeight="semibold" whiteSpace="nowrap" color={color}>{money(value)}</Box>;
      }
      if (["notes", "remarks", "lines", "history"].includes(accessor)) {
        return <Box fontSize="sm" whiteSpace="pre-line" overflowWrap="anywhere">{value || "—"}</Box>;
      }
      if (accessor === "date") return tableDate(value) || "—";
      return value ?? "—";
    },
  }));
}

export default function ReportPage(props) {
  return <ReportContent key={props.selection} {...props} />;
}

function ReportContent({
  report,
  title,
  embedded = false,
  initialSearch = "",
  loadReport,
  fallback = "/dashboard",
  children,
  selection,
  Action,
  ContentWrapper = Fragment,
  Summary = SummaryCards,
  Results = Fragment,
  Chart = ReportChart,
}) {
  const [filters, setFilters] = useState({
    ...emptyFilters,
    query: initialSearch,
  });
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({});
  const ready = !report.entity || report.allowAll || Boolean(selection);
  const loading = ready && result.version !== version;
  const { rows = [], refreshed, settings, failed } = result;

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    loadReport(report, controller.signal, selection)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ ...data, version });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setResult((previous) => ({ ...previous, failed: true, version }));
      });
    return () => controller.abort();
  }, [report, version, ready, selection, loadReport]);

  const matches = filterRows(rows, filters);
  const actions = {
    disabled: loading || failed || result.actionDisabled,
    onSaved: () => setVersion((v) => v + 1),
  };
  const stats = report.stats(matches);
  const statuses = [...new Set(rows.map((row) => row.status))].sort();
  if (filters.status && !statuses.includes(filters.status))
    statuses.push(filters.status);
  const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
  const update = (changes) => {
    setPage(1);
    setFilters((previous) => ({ ...previous, ...changes }));
  };

  return (
    <Box minW={0}>
      {!embedded && <PageNavigation fallback={fallback} />}
      <ReportHeader title={embedded ? undefined : title} subtitle={report.subtitle}>
        <ReceiptPrintButton
          animate={report.filename === "receipts"}
          reference="Receipts report"
          variant="outline"
          colorScheme="teal"
          isDisabled={!matches.length}
        >
          Print Report
        </ReceiptPrintButton>
        <Button
          leftIcon={<FaFileExport />}
          variant="outline"
          colorScheme="teal"
          onClick={() => exportRows(report, matches)}
          isDisabled={!matches.length}
        >
          Export CSV
        </Button>
        {ready && (
          <RefreshButton
            loading={loading}
            onClick={() => setVersion((v) => v + 1)}
          >
            {failed ? "Retry" : "Refresh"}
          </RefreshButton>
        )}
      </ReportHeader>
      <ContentWrapper>
      {typeof children === "function"
        ? children({ ...result, matches })
        : children}
      {failed && !loading && (
        <Alert status="error" mb={spacing.lg}>
          {refreshed
            ? "Refresh failed. Showing the last successful results."
            : "Could not load the report. Please retry."}
        </Alert>
      )}
      {loading && !refreshed && <TableLoader rows={5} />}
      {refreshed && (
        <>
          {settings && (
            <Text mb={spacing.md}>
              Deployment language · {settings.language} · Time zone ·{" "}
              {settings.timezone}
            </Text>
          )}
          <Summary
            stats={stats}
            columns={embedded ? { base: 1, md: 3 } : undefined}
          />
          {!report.overall && (
            <ReportFilters
              report={report}
              filters={filters}
              statuses={statuses}
              branches={result.branches}
              update={update}
              reset={() => update(emptyFilters)}
              action={Action && <Action report={report} {...actions} />}
            />
          )}
          {report.columns.status &&
            !report.fixedStatus &&
            (!embedded || statuses.length > 1) &&
            matches.length > 0 && (
              <Chart
                rows={matches}
                label={report.columns.status}
                statusColors={report.statusColors}
              />
            )}
          <Results>
          <Flex justify="space-between" gap={2} wrap="wrap" mb={3}>
            <Text variant="muted" role="status">
              {matches.length} of {rows.length} records found
            </Text>
            <Text variant="muted">
              Last refreshed {refreshed.toLocaleString()}
            </Text>
          </Flex>
          <DataTable responsive
            tools={!report.overall && <SavedFilters filters={filters} scope={report.filename} apply={saved => update(restoreReportFilters(saved))} />}
            columns={report.tableColumns ?? columnsFor(report, actions, filters.query)}
            data={matches}
            emptyMessage={
              rows.length
                ? "No matching records. Try changing or resetting the filters."
                : "No records available"
            }
            page={Math.min(page, totalPages)}
            pageSize={pageSize}
            onSortChange={() => setPage(1)}
          />
          <Pagination
            page={Math.min(page, totalPages)}
            count={matches.length}
            pageSize={pageSize}
            onChange={(next, size) => {
              setPage(next);
              setPageSize(size);
            }}
          />
          </Results>
          <PrintReport
            title={title}
            report={report}
            filters={filters}
            stats={stats}
            rows={matches}
            settings={settings}
            refreshed={refreshed}
          />
        </>
      )}
      </ContentWrapper>
    </Box>
  );
}
