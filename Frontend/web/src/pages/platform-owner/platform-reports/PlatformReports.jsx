import { useEffect, useState } from "react";
import { Box, Button, Flex } from "@chakra-ui/react";
import { FaFileExport, FaPrint } from "react-icons/fa";
import {
  Alert, DataTable, RefreshButton, SummaryCards, PageHeader, PageNavigation, Pagination, StatusBadge, TableLoader, Text,
} from "../../../components/common";
import { spacing } from "../../../styles/common/spacing";
import overview from "./platform-overview/PlatformOverview";
import retailers from "./retailer-report/RetailerReport";
import branches from "./branch-report/BranchReport";
import subscriptions from "./subscription-report/SubscriptionReport";
import payments from "./revenue-payment-report/RevenuePaymentReport";
import users from "./user-report/UserReport";
import system from "./system-report/SystemReport";
import { loadReport } from "./shared/loadReport";
import { exportRows, filterRows, money } from "./shared/metrics";
import ReportFilters from "./shared/ReportFilters";
import { ReportChart } from "./shared/ReportSummary";
import PrintReport from "./shared/PrintReport";

const reports = {
  "platform-overview-report": overview,
  "retailer-report": retailers,
  "branch-report": branches,
  "subscription-report": subscriptions,
  "platform-revenue-report": payments,
  "user-report": users,
  "system-report": system,
};
const emptyFilters = { query: "", status: "", from: "", to: "" };
const pageSize = 10;
const badgeColors = {
  Active: "active", Inactive: "inactive", Success: "success", Failed: "danger", Deleted: "danger",
  Expired: "warning", Suspended: "warning", Pending: "warning",
};

function columnsFor(report) {
  return Object.entries(report.columns).map(([accessor, Header]) => ({
    accessor, Header,
    Cell: row => {
      const value = row[accessor];
      if (accessor === "status") return <StatusBadge status={badgeColors[value] ?? "info"}>{value}</StatusBadge>;
      if (accessor === "amount") return money(value);
      return value ?? "—";
    },
  }));
}

export default function PlatformReports({ section, title, initialSearch = "" }) {
  const report = reports[section];
  const [filters, setFilters] = useState({ ...emptyFilters, query: initialSearch });
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({});
  const loading = result.version !== version;
  const { rows = [], refreshed, settings, failed } = result;

  useEffect(() => {
    const controller = new AbortController();
    loadReport(report, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ ...data, version });
    }).catch(() => {
      if (!controller.signal.aborted) setResult(previous => ({ ...previous, failed: true, version }));
    });
    return () => controller.abort();
  }, [report, version]);

  const matches = filterRows(rows, filters);
  const stats = report.stats(matches);
  const statuses = [...new Set(rows.map(row => row.status))].sort();
  if (filters.status && !statuses.includes(filters.status)) statuses.push(filters.status);
  const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
  const update = changes => {
    setPage(1);
    setFilters(previous => ({ ...previous, ...changes }));
  };

  return (
    <Box>
      <PageNavigation fallback={report === overview ? "/dashboard" : "/reports/overview"} />
      <PageHeader title={title} subtitle={report.subtitle}>
        <Flex gap={3} wrap="wrap" justify={{ base: "flex-start", lg: "flex-end" }}>
          <Button leftIcon={<FaPrint />} variant="outline" colorScheme="teal"
            onClick={() => window.print()} isDisabled={!matches.length}>Print Report</Button>
          <Button leftIcon={<FaFileExport />} variant="outline" colorScheme="teal"
            onClick={() => exportRows(report, matches)} isDisabled={!matches.length}>Export CSV</Button>
          <RefreshButton loading={loading} onClick={() => setVersion(v => v + 1)}>
            {failed ? "Retry" : "Refresh"}
          </RefreshButton>
        </Flex>
      </PageHeader>
      {failed && !loading && <Alert status="error" mb={spacing.lg}>
        {refreshed ? "Refresh failed. Showing the last successful results." : "Could not load the report. Please retry."}
      </Alert>}
      {loading && !refreshed && <TableLoader rows={5} />}
      {refreshed && <>
        {settings && <Text mb={spacing.md}>Deployment language · {settings.language} · Time zone · {settings.timezone}</Text>}
        <SummaryCards stats={stats} />
        <ReportFilters report={report} filters={filters} statuses={statuses} update={update} reset={() => update(emptyFilters)} />
        {matches.length > 0 && <ReportChart rows={matches} label={report.columns.status} />}
        <Flex justify="space-between" gap={2} wrap="wrap" mb={3}>
          <Text variant="muted" role="status">{matches.length} of {rows.length} records found</Text>
          <Text variant="muted">Last refreshed {refreshed.toLocaleString()}</Text>
        </Flex>
        <DataTable columns={columnsFor(report)} data={matches} emptyMessage="No records available"
          page={Math.min(page, totalPages)} pageSize={pageSize} onSortChange={() => setPage(1)} />
        {totalPages > 1 && <Pagination page={Math.min(page, totalPages)} totalPages={totalPages} onPageChange={setPage} />}
        <PrintReport title={title} report={report} filters={filters} stats={stats} rows={matches}
          settings={settings} refreshed={refreshed} />
      </>}
    </Box>
  );
}
