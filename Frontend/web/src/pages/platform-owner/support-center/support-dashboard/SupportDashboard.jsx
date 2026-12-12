import { useState } from "react";
import { Flex, Grid } from "@chakra-ui/react";
import {
  FaChartBar, FaCheckCircle, FaClipboardList, FaClock, FaExclamationTriangle, FaFolderOpen, FaLock,
} from "react-icons/fa";
import {
  BarChart, DashboardPanel, FilterButtons, PanelLink, QuickActions, SummaryCards, Text,
} from "../../../../components/common";
import { panels } from "../../../../styles/components/layout/dashboardPanels";
import { spacing } from "../../../../styles/common/spacing";
import AllSupportTickets from "../all-support-tickets/AllSupportTickets";
import { supportSummary } from "./summary";

const icons = [FaClipboardList, FaFolderOpen, FaClock, FaExclamationTriangle];
const actions = [
  { label: "All tickets", path: "/support/tickets", icon: FaClipboardList, tone: "blue" },
  { label: "Open", path: "/support/tickets?status=open", icon: FaFolderOpen, tone: "rose" },
  { label: "In progress", path: "/support/tickets?status=in_progress", icon: FaClock, tone: "amber" },
  { label: "Resolved", path: "/support/tickets?status=resolved", icon: FaCheckCircle, tone: "green" },
  { label: "Closed", path: "/support/tickets?status=closed", icon: FaLock, tone: "teal" },
  { label: "Analytics", path: "/support/analytics", icon: FaChartBar, tone: "violet" },
];
const views = [
  { label: "Needs attention", value: "priority" },
  { label: "Newest tickets", value: "recent" },
];

export default function SupportDashboard({ tickets, refreshed, refresh }) {
  const [view, setView] = useState("priority");
  const { stats, outstanding, trend, week } = supportSummary(tickets, refreshed);
  const rows = view === "priority" ? outstanding : tickets;
  return (
    <>
      <SummaryCards stats={stats} icons={icons} />
      <Grid sx={panels.top}>
        <DashboardPanel area="chart" icon={FaChartBar} title="Tickets created"
          action={<PanelLink to="/support/analytics">View analytics</PanelLink>}>
          <Text variant="muted">{week} in the last 7 days, including today</Text>
          <BarChart data={trend} />
        </DashboardPanel>
        <QuickActions actions={actions} area="actions" />
      </Grid>
      <DashboardPanel title="Ticket queue" tone="blue" icon={FaClipboardList}
        action={<PanelLink to="/support/tickets">View all tickets</PanelLink>}>
        <FilterButtons label="Ticket queue" options={views} value={view} onChange={setView} />
        <Flex justify="space-between" gap={spacing.sm} wrap="wrap" mb={spacing.md}>
          <Text variant="muted">{view === "priority" ? "Open and in progress · Highest priority first" : "All statuses"}
            {" · "}{Math.min(5, rows.length)} of {rows.length}</Text>
          <Text variant="muted">Last refreshed {refreshed.toLocaleString()}</Text>
        </Flex>
        <AllSupportTickets refreshed={refreshed} rows={rows.slice(0, 5)} refresh={refresh} />
      </DashboardPanel>
    </>
  );
}
