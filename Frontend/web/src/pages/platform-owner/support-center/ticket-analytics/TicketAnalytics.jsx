import { SimpleGrid } from "@chakra-ui/react";
import { FaChartPie, FaFlag } from "react-icons/fa";
import { BarChart, DashboardPanel, DonutChart, Text } from "../../../../components/common";
import { panels, chartPalette } from "../../../../styles/components/layout/dashboardPanels";
import { priorities, statuses } from "../shared/tickets";
import TicketCategories from "../ticket-categories/TicketCategories";

export default function TicketAnalytics({ rows }) {
  const counts = (key, choices) => Object.entries(choices).map(([value, label], i) => ({
    label, value: rows.filter(row => row[key] === value).length, color: chartPalette[i],
  }));
  return rows.length ? <>
    <SimpleGrid sx={panels.grid}>
      <DashboardPanel title="Ticket status" icon={FaChartPie}>
        <DonutChart data={counts("status", statuses)} centerLabel="Tickets" />
      </DashboardPanel>
      <DashboardPanel title="Priority" icon={FaFlag} tone="violet">
        <BarChart data={counts("priority", priorities)} />
      </DashboardPanel>
    </SimpleGrid>
    <TicketCategories rows={rows} />
  </> : <Text variant="muted" textAlign="center">No records available</Text>;
}
