import { daysToExpiry } from "../../../utils/reporting";
import { useEffect, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { Box, Flex, Grid, Stack } from "@chakra-ui/react";
import {
  FaBoxes,
  FaCalendarAlt,
  FaChartBar,
  FaChartLine,
  FaArrowRight,
  FaChartPie,
  FaFileInvoice,
  FaRupeeSign,
  FaShoppingCart,
  FaTrophy,
  FaUserFriends,
  FaWallet,
  FaCoins,
} from "react-icons/fa";
import {
  AccentButton,
  Alert,
  BarChart,
  DataTable,
  DashboardPanel,
  DailyComparison,
  ExpiryBadge,
  DonutChart,
  LineChart,
  OutlineButton,
  PageHeader,
  PanelLink,
  PanelRow,
  RefreshButton,
  StatusBadge,
  SummaryCards,
  TableLoader,
  Text,
} from "../../../components/common";
import {
  chartPalette,
  panels,
} from "../../../styles/components/layout/dashboardPanels";
import { spacing } from "../../../styles/common/spacing";
import useAuth from "../../../hooks/useAuth";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import QuickReorder from "../inventory/QuickReorder";
import { ROLES } from "../../../config/roles";
import { invoiceDateTime } from "../sales/catalog";
import { dashboard } from "../../../styles/components/layout";
import { money } from "../../shared/reports/metrics";
import { BillingActions, DashboardSections } from "./DashboardSections";

const dateLabel = (day) =>
  new Date(day + "T00:00:00").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });

const compactMoney = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  notation: "compact",
});
const invoiceColumns = [
  { Header: "Invoice", accessor: "invoice_no" },
  {
    Header: "Branch",
    accessor: "branch__name",
    Cell: (row) => row.branch__name || "—",
  },
  { Header: "Date and time", accessor: "created_at", Cell: invoiceDateTime },
  {
    Header: "Billed",
    accessor: "net_amount",
    sortValue: (row) => Number(row.net_amount),
    Cell: (row) => money(row.net_amount),
  },
];

function Trend({ data }) {
  const [invoices, setInvoices] = useState(false);
  const chart = data?.billing.map((row) => ({
    label: dateLabel(row.day),
    value: invoices ? row.invoices : Number(row.amount),
  }));
  return (
    <DashboardPanel
      area="chart"
      icon={invoices ? FaFileInvoice : FaRupeeSign}
      tone={invoices ? "blue" : "teal"}
      title={invoices ? "Daily invoices" : "Daily billing"}
      action={
        <OutlineButton
          sx={panels.compactButton}
          onClick={() => setInvoices((value) => !value)}
        >
          {invoices ? "Show billing" : "Show invoices"}
        </OutlineButton>
      }
    >
      <Text variant="muted">
        Last 7 days · Completed invoices before returns · IST
      </Text>
      <DailyComparison chart={chart} format={invoices ? undefined : money} />
      {!chart ? (
        <Text>Data unavailable</Text>
      ) : invoices ? (
        <LineChart data={chart} label="Completed invoices by day" />
      ) : (
        <BarChart
          data={chart}
          formatValue={(value) => compactMoney.format(value)}
        />
      )}
    </DashboardPanel>
  );
}

function TopProducts({ products = [] }) {
  return (
    <DashboardPanel
      icon={FaTrophy}
      tone="green"
      title="Top 5 selling products"
      action={<PanelLink to="/reports/sales" />}
    >
      <Stack spacing={spacing.md}>
        <Text variant="muted">Last 7 days · Units sold after returns</Text>
        {!products.length && (
          <Text variant="muted">No sales to rank for this period.</Text>
        )}
        {products.map((product, index) => (
          <Box key={product.product_id}>
            <Flex align="center" gap={2} mb={1}>
              <Text fontWeight="bold" color="teal.600">
                #{index + 1}
              </Text>
              <Text flex={1} minW={0} overflowWrap="anywhere">
                {product.product__name}
              </Text>
              <Text fontWeight="semibold">
                {product.units.toLocaleString("en-IN")}{" "}
                {product.units === 1 ? "unit" : "units"}
              </Text>
            </Flex>
            <Box bg="blackAlpha.100" rounded="full" aria-hidden="true">
              <Box
                bg={chartPalette[index]}
                h="6px"
                rounded="full"
                w={(product.units / products[0].units) * 100 + "%"}
              />
            </Box>
          </Box>
        ))}
      </Stack>
    </DashboardPanel>
  );
}

function FrequentCustomers({ customers = [] }) {
  return (
    <DashboardPanel
      icon={FaUserFriends}
      tone="violet"
      title="Frequent customers"
      action={<PanelLink to="/masters/customers">View customers</PanelLink>}
    >
      <Stack spacing={spacing.sm}>
        <Text variant="muted">
          Top 5 by distinct purchase days · Last 30 days
        </Text>
        {!customers.length && (
          <Text variant="muted">
            No registered customers purchased on two or more days in this
            period.
          </Text>
        )}
        {customers.map((customer, index) => (
          <Flex
            key={customer.customer_id}
            as={Link}
            to={"/reports/customer-ledger?customer=" + customer.customer_id}
            aria-label={"View customer ledger for " + customer.customer__name}
            gap={3}
            align="center"
            borderTopWidth="1px"
            pt={2}
            _hover={{ textDecoration: "underline" }}
          >
            <Text fontWeight="bold" color="teal.600">
              #{index + 1}
            </Text>
            <Box flex={1} minW={0}>
              <Text fontWeight="semibold" overflowWrap="anywhere">
                {customer.customer__name}
              </Text>
              <Text variant="muted">
                Last purchase · {dateLabel(customer.last_visit)}
              </Text>
            </Box>
            <StatusBadge status="info">{customer.visit_days} days</StatusBadge>
          </Flex>
        ))}
      </Stack>
    </DashboardPanel>
  );
}

function Details({ data, access }) {
  const batches = [
    {
      label: "Within 30 days",
      value: data.expiring_count,
      color: chartPalette[2],
    },
    {
      label: "31–60 days",
      value: data.expiring_60 - data.expiring_count,
      color: chartPalette[1],
    },
    {
      label: "61–90 days",
      value: data.expiring_90 - data.expiring_60,
      color: chartPalette[3],
    },
    {
      label: "After 90 days",
      value: data.available_batches - data.expiring_90,
      color: chartPalette[0],
    },
  ];
  const week = data.billing.reduce((sum, row) => sum + Number(row.amount), 0);
  return (
    <>
      <Grid sx={panels.grid}>
        <DashboardPanel
          icon={FaChartPie}
          tone="violet"
          title="Available batches"
          action={<PanelLink to="/inventory/batches">View batches</PanelLink>}
        >
          {data.available_batches ? (
            <DonutChart centerLabel="Batches" data={batches} />
          ) : (
            <Text variant="muted">No available batches.</Text>
          )}
        </DashboardPanel>
        <DashboardPanel
          icon={FaChartBar}
          tone="blue"
          title="Retailer snapshot"
          action={<PanelLink to="/reports/stock" />}
        >
          <Stack spacing={spacing.sm}>
            <PanelRow
              to="/sales"
              label="Invoices today"
              value={data.billing.at(-1).invoices}
            />
            <PanelRow label="Subscription plan" value={access?.plan || "—"} />
            <PanelRow
              to="/branches"
              label="Retailer branches"
              value={access?.branches ?? "—"}
            />
            <PanelRow
              to="/masters/products"
              label="Retailer products"
              value={access?.products ?? "—"}
            />
            <PanelRow
              to="/masters/customers"
              label={
                data.sections?.branch_name
                  ? "Assigned customers"
                  : "Active customers"
              }
              value={data.sections?.customers ?? "—"}
            />
            <PanelRow
              to="/reports/sales"
              label="Billed in 7 days"
              value={money(week)}
            />
          </Stack>
        </DashboardPanel>
        <TopProducts products={data.top_products} />
        <FrequentCustomers customers={data.frequent_customers} />
        <DashboardPanel
          fullWidth
          icon={FaCalendarAlt}
          tone="amber"
          title="Upcoming expirations"
          action={<PanelLink to="/inventory/operations" />}
        >
          <Stack spacing={spacing.sm}>
            <Text variant="muted">
              {data.expiring_90
                ? `Next 90 days · Showing ${data.expiring_batches.length} of ${data.expiring_90}`
                : "No available batches expire in the next 90 days."}
            </Text>
            {data.expiring_batches.map((batch) => (
              <PanelRow
                key={batch.id}
                label={`${batch.product__name} · ${batch.branch__name} · ${batch.batch_no} · ${batch.available_qty} available`}
                value={
                  <Box title={dateLabel(batch.expiry_date)}>
                    <ExpiryBadge days={daysToExpiry(batch.expiry_date, data.billing.at(-1).day)} limit={90} />
                  </Box>
                }
              />
            ))}
          </Stack>
        </DashboardPanel>
      </Grid>
      <Box mb={spacing.xl}>
        <DashboardPanel
          icon={FaFileInvoice}
          tone="rose"
          title="Recent invoices"
          action={<PanelLink to="/sales">View sales</PanelLink>}
        >
          <DataTable
            columns={invoiceColumns}
            data={data.recent_invoices || []}
            emptyMessage="No completed invoices."
          />
        </DashboardPanel>
      </Box>
    </>
  );
}

function InsightsButton({ branch }) {
  return (
    <AccentButton
      as={Link}
      to={branch ? "/insights?branch=" + branch : "/insights"}
      leftIcon={<FaChartLine />}
      rightIcon={<FaArrowRight />}
      sx={panels.headerButton}
    >
      Business insights
    </AccentButton>
  );
}

function AdminDashboard({ branch }) {
  const { branding, notifications } = useOutletContext();
  const [version, refresh] = useState(0);
  const [result, setResult] = useState(null);
  const loading = result?.version !== version;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.allSettled([
      api.get(ENDPOINTS.REPORT_DASHBOARD, {
        signal,
        params: branch ? { branch } : undefined,
      }),
      api.get(ENDPOINTS.INVENTORY_ACCESS, { signal }),
    ]).then(([report, access]) => {
      if (!signal.aborted)
        setResult({
          version,
          data: report.value?.data?.data,
          access: access.value?.data,
          time: report.value?.data?.data ? new Date() : null,
        });
    });
    return () => controller.abort();
  }, [version, branch]);

  const reload = () => refresh((value) => value + 1);
  const data = result?.data?.billing?.length ? result.data : null;
  const today = data?.billing.at(-1);
  const access = result?.access;
  const notice =
    access && Object.hasOwn(access, "write_error")
      ? access.write_error
      : "Could not verify your plan. Refresh to try again.";
  return (
    <Box minW={0}>
      <PageHeader
        title="Dashboard"
        titleAction={<InsightsButton branch={branch} />}
        subtitle={
          branding.name +
          " · " +
          (branch
            ? data?.sections?.branch_name || "Branch " + branch
            : "All branches") +
          (result?.time ? " · Updated " + result.time.toLocaleString() : "")
        }
      >
        <Flex wrap="wrap" gap={spacing.md}>
          <RefreshButton loading={loading} onClick={reload} />
          <OutlineButton
            as={Link}
            to="/reports/sales"
            leftIcon={<FaChartBar />}
            sx={panels.headerButton}
          >
            Sales Reports
          </OutlineButton>
        </Flex>
      </PageHeader>
      {!result ? (
        <TableLoader rows={5} />
      ) : (
        <>
          {notice && (
            <Alert status="warning" mb={spacing.lg}>
              {notice}
            </Alert>
          )}
          {!data ? (
            <Alert status="warning" mb={spacing.lg}>
              Dashboard figures could not be loaded. Refresh or select another
              branch.
            </Alert>
          ) : (
            <SummaryCards
              icons={[
                FaRupeeSign,
                FaChartLine,
                FaWallet,
                FaCoins,
                FaShoppingCart,
                FaBoxes,
              ]}
              stats={[
                ["Billed today", money(today.amount)],
                [
                  "Gross profit today",
                  data.gross_profit_today == null
                    ? "Unavailable"
                    : money(data.gross_profit_today),
                ],
                ["Expenses today", money(data.expenses_today)],
                [
                  "Net profit today",
                  data.net_profit_today == null
                    ? "Unavailable"
                    : money(data.net_profit_today),
                ],
                ["Purchases today", money(data.purchases_today)],
                [
                  "Available units",
                  data.available_units.toLocaleString("en-IN"),
                ],
              ]}
            />
          )}
          {Number(data?.stock_losses_today) > 0 && (
            <Text mb={spacing.md} fontSize="sm">Recorded expiry and damage losses deducted today · {money(data.stock_losses_today)}</Text>
          )}
          {data && data.gross_profit_today == null && (
            <Alert status="warning" mb={spacing.lg}>
              Gross profit is unavailable because some invoices lack matching
              stock cost records.
            </Alert>
          )}
          <QuickReorder collapseWhenEmpty branch={branch} refresh={result?.time} />
          <Grid sx={panels.top}>
            <BillingActions
              branch={branch}
              disabled={loading || Boolean(notice) || Boolean(branch && !data)}
              onSaved={reload}
            />
            <Trend data={data} />
          </Grid>
          {data && <Details data={data} access={access} />}
        </>
      )}
      {result && (
        <DashboardSections
          data={result.data}
          access={result.access}
          unread={notifications.unreadCount ?? 0}
        />
      )}
    </Box>
  );
}

export default function RetailerDashboard() {
  const { role } = useAuth();
  const [params] = useSearchParams();
  const branch = params.get("branch") || "";
  return role === ROLES.SUPER_ADMIN ? (
    <AdminDashboard key={branch} branch={branch} />
  ) : (
    <Box sx={dashboard.dashboardWrapper}>
      <PageHeader
        title="Dashboard"
        subtitle="Welcome back 👋"
        titleAction={role === ROLES.ADMIN && <InsightsButton />}
      />
      {role === ROLES.ADMIN && <QuickReorder collapseWhenEmpty />}
    </Box>
  );
}
