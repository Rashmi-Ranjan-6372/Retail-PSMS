import { useEffect, useState } from "react";
import { Box, Flex, Grid, Stack } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { FaChartBar, FaChartPie, FaReceipt, FaClock, FaCreditCard, FaRupeeSign, FaStore } from "react-icons/fa";
import {
  AccentButton, Alert, BarChart, DataTable, DonutChart, DashboardPanel, FilterButtons, LineChart,
  OutlineButton, PageHeader, PanelLink, PanelRow, QuickActions, RefreshButton, SummaryCards, StatusBadge, TableLoader, Text,
} from "../../../components/common";
import { panels, chartPalette } from "../../../styles/components/layout/dashboardPanels";
import { spacing } from "../../../styles/common/spacing";
import { loadSource } from "../platform-reports/shared/loadReport";
import { label, money } from "../../shared/reports/metrics.js";
import { quickActions } from "./quickActions";
import { dashboardMetrics } from "./dashboardMetrics";

const sources = ["retailers", "subscriptions", "payments", "branches", "backups"];
const icons = [FaStore, FaCreditCard, FaRupeeSign, FaClock];
const paymentOptions = ["all", "pending", "failed"].map(value => ({ value, label: label(value) }));
const revenueFormat = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact" });
const paymentColumns = [
  { Header: "Retailer", accessor: "retailer_name", Cell: row => row.retailer_name || "—" },
  { Header: "Plan", accessor: "plan_name", Cell: row => row.plan_name || "—" },
  { Header: "Payment date", accessor: "payment_date", Cell: row => row.payment_date ? new Date(row.payment_date).toLocaleDateString("en-IN") : "—" },
  { Header: "Amount", accessor: "amount", sortValue: row => Number(row.amount), Cell: row => money(row.amount) },
  { Header: "Status", accessor: "payment_status", Cell: row => (
    <StatusBadge status={{ success: "success", failed: "danger", pending: "warning" }[row.payment_status] || "info"}>
      {label(row.payment_status)}
    </StatusBadge>
  ) },
];

export default function PlatformDashboard() {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [showRevenue, setShowRevenue] = useState(true);
  const loading = result?.version !== version;

  useEffect(() => {
    const controller = new AbortController();
    Promise.allSettled(sources.map(source => loadSource(source, controller.signal))).then(results => {
      if (controller.signal.aborted) return;
      const data = {};
      const failed = [];
      results.forEach((result, i) => {
        if (result.status === "fulfilled") data[sources[i]] = result.value;
        else failed.push(sources[i]);
      });
      const now = new Date();
      setResult({ ...dashboardMetrics(data, now), failed, now, version });
    });
    return () => controller.abort();
  }, [version]);

  const chart = showRevenue ? result?.revenue : result?.registrations;
  const unavailable = <Text variant="muted">Data unavailable</Text>;
  return (
    <Box minW={0}>
      <PageHeader title="Dashboard" subtitle={result && result.failed.length < sources.length
        ? "Platform overview · Updated " + result.now.toLocaleString() : "Platform overview"}>
        <Flex wrap="wrap" gap={spacing.md}>
          <RefreshButton loading={loading} onClick={() => setVersion(v => v + 1)} />
          <OutlineButton as={Link} to="/platform-health" sx={panels.headerButton}>Platform health</OutlineButton>
          <AccentButton as={Link} to="/reports/overview" leftIcon={<FaChartBar />} sx={panels.headerButton}>
            Platform Reports
          </AccentButton>
        </Flex>
      </PageHeader>
      {!result ? <TableLoader rows={5} /> : <>
        {result.failed.length > 0 && <Alert status="warning" mb={spacing.lg}>
          Could not load {result.failed.join(", ")}. Refresh to retry.
        </Alert>}
        <SummaryCards stats={result.stats} icons={icons} />
        <Grid sx={panels.top}>
          <QuickActions actions={quickActions} area="actions" />
          <DashboardPanel icon={showRevenue ? FaRupeeSign : FaStore} tone={showRevenue ? "teal" : "blue"} area="chart"
            title={showRevenue ? "Monthly revenue" : "Retailer registrations"} action={
              <OutlineButton sx={panels.compactButton} onClick={() => setShowRevenue(v => !v)}>
                {showRevenue ? "Show registrations" : "Show revenue"}
              </OutlineButton>
            }>
            <Text variant="muted">Last six months including this month{showRevenue && " · Successful payments only"}</Text>
            {!chart ? unavailable : showRevenue
              ? <BarChart data={chart} formatValue={value => revenueFormat.format(value)} />
              : <LineChart data={chart} />}
          </DashboardPanel>
        </Grid>
        <Grid sx={panels.grid}>
          <DashboardPanel icon={FaChartPie} tone="violet" title="Subscription status" action={<PanelLink to="/reports/subscriptions" />}>
            {!result.distribution ? unavailable : !result.distribution.length ? <Text>No records available</Text>
              : <DonutChart centerLabel="Subscriptions" data={result.distribution.map((item, i) => ({
                ...item, color: chartPalette[i % chartPalette.length],
              }))} />}
          </DashboardPanel>
          <DashboardPanel icon={FaChartBar} tone="blue" title="Platform snapshot" action={<PanelLink to="/reports/overview" />}>
            <Stack spacing={spacing.sm}>
              {result.overview.map(([name, value, path]) => (
                <PanelRow key={name} to={path} label={name} value={value} />
              ))}
            </Stack>
          </DashboardPanel>
          <DashboardPanel icon={FaClock} tone="amber" title="Upcoming expirations" fullWidth action={
              <PanelLink to="/subscriptions/retailers">Manage subscriptions</PanelLink>
            }>
            {!result.expiring ? unavailable : !result.expiring.length ? <Text variant="muted">No active subscriptions expire in the next 30 days.</Text> : (
              <Stack spacing={spacing.sm}>
                <Text variant="muted">Next 30 days · Showing {Math.min(5, result.expiring.length)} of {result.expiring.length}</Text>
                {result.expiring.slice(0, 5).map(row => (
                  <PanelRow key={row.id} label={`${row.retailer_name} · ${row.plan_name}`}
                    value={<StatusBadge status="warning">{row.expiry_date}</StatusBadge>} />
                ))}
              </Stack>
            )}
          </DashboardPanel>
        </Grid>
        <DashboardPanel icon={FaReceipt} tone="rose" title="Recent payments" action={<PanelLink to="/reports/revenue" />}>
          {result.paymentLists.all ? <>
            <FilterButtons label="Filter recent payments" options={paymentOptions}
              value={paymentFilter} onChange={setPaymentFilter} />
            <DataTable columns={paymentColumns} data={result.paymentLists[paymentFilter]} emptyMessage="No records available" />
          </> : unavailable}
        </DashboardPanel>
      </>}
    </Box>
  );
}
