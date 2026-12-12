import { useEffect, useState } from "react";
import { Box, Flex, SimpleGrid } from "@chakra-ui/react";
import { useLocation, useSearchParams } from "react-router-dom";
import { FaClipboardList, FaClock, FaExclamationTriangle, FaCheckCircle } from "react-icons/fa";
import {
  Alert, FilterSection, PageHeader, PageNavigation, RefreshButton, SearchFilter,
  StatusFilter, SummaryCards, TableLoader, Text, TextInput,
} from "../../../components/common";
import { spacing } from "../../../styles/common/spacing";
import { loadTickets } from "./shared/supportApi";
import { category, emptyFilters, filterTickets, options, priorities, statuses } from "./shared/tickets";
import AllSupportTickets from "./all-support-tickets/AllSupportTickets";
import SupportDashboard from "./support-dashboard/SupportDashboard";
import TicketAnalytics from "./ticket-analytics/TicketAnalytics";

const icons = [FaClipboardList, FaCheckCircle, FaClock, FaExclamationTriangle];
const pages = {
  "ticket-analytics": [TicketAnalytics, "Compare ticket volume by status, priority and category."],
};

export default function SupportCenter({ section }) {
  const location = useLocation();
  const dashboard = section.id === "support-dashboard";
  const [Page, subtitle] = pages[section.id] ?? [AllSupportTickets, "Review retailer requests, reply and update ticket status."];
  const [params, setParams] = useSearchParams();
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({});
  const { tickets, failed, refreshed } = result;
  const loading = result.version !== version;
  const refresh = () => setVersion(v => v + 1);
  const filters = Object.fromEntries(Object.keys(emptyFilters).map(key => [key, params.get(key) ?? ""]));
  const field = key => ({
    value: filters[key],
    onChange: event => {
      const next = new URLSearchParams(params);
      if (event.target.value) next.set(key, event.target.value);
      else next.delete(key);
      setParams(next, { replace: true });
    },
  });

  useEffect(() => {
    const controller = new AbortController();
    loadTickets(controller.signal).then(tickets => {
      if (!controller.signal.aborted) setResult({ tickets, version, refreshed: new Date() });
    }).catch(() => {
      if (!controller.signal.aborted) setResult(previous => ({ ...previous, failed: true, version }));
    });
    return () => controller.abort();
  }, [version]);

  const queue = tickets ?? [];
  const rows = filterTickets(queue, filters);
  const categories = [...new Set(queue.map(category))].sort();
  if (filters.category && !categories.includes(filters.category)) categories.push(filters.category);
  const active = Object.keys(emptyFilters).filter(key => filters[key].trim());
  const stats = filters.status ? [
    ["Tickets", rows.length],
    ["Retailers", new Set(rows.map(row => row.retailer_name)).size],
    ["Unassigned", rows.filter(row => !row.assigned_to_name).length],
    ["High or critical", rows.filter(row => ["high", "critical"].includes(row.priority)).length],
  ] : [
    ["Tickets", rows.length],
    ["Resolved or closed", rows.filter(row => ["resolved", "closed"].includes(row.status)).length],
    ["In progress", rows.filter(row => row.status === "in_progress").length],
    ["High or critical", rows.filter(row => ["high", "critical"].includes(row.priority)).length],
  ];

  return (
    <Box>
      <PageNavigation fallback={dashboard ? "/dashboard" : "/support/dashboard"} />
      <PageHeader title={section.label} subtitle={dashboard ? "Track incoming requests and prioritize outstanding tickets." : subtitle}>
        <RefreshButton loading={loading} onClick={refresh}>{failed ? "Retry" : "Refresh"}</RefreshButton>
      </PageHeader>
      {failed && !loading && <Alert status="error" mb={spacing.lg}>
        {tickets ? "Refresh failed. Showing the previous ticket list." : "Could not load support tickets. Please retry."}
      </Alert>}
      {!tickets && loading && <TableLoader rows={5} />}
      {tickets && dashboard && <SupportDashboard tickets={tickets} refreshed={refreshed} refresh={refresh} />}
      {tickets && !dashboard && <>
        <SummaryCards stats={stats} icons={icons} />
        <FilterSection mb={spacing.xl} activeFilterCount={active.length} onReset={() => setParams({}, { replace: true })}>
          <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} gap={spacing.md}>
            <SearchFilter label="Search" placeholder="Subject, retailer, branch or user" {...field("search")} />
            <StatusFilter label="Status" {...field("status")}
              options={[{ value: "", label: "All statuses" }, ...options(statuses)]} />
            <StatusFilter label="Priority" {...field("priority")}
              options={[{ value: "", label: "All priorities" }, ...options(priorities)]} />
            <StatusFilter label="Category" {...field("category")}
              options={[{ value: "", label: "All categories" }, ...categories.map(value => ({ value, label: value }))]} />
            <TextInput type="date" label="Created from" {...field("from")} />
            <TextInput type="date" label="Created through" {...field("to")} />
          </SimpleGrid>
          {filters.to && filters.from > filters.to && <Alert status="warning" mt={spacing.md}>Check the date range.</Alert>}
        </FilterSection>
        <Flex justify="space-between" wrap="wrap" gap={spacing.sm} mb={spacing.md}>
          <Text variant="muted" role="status">{rows.length} of {queue.length} tickets</Text>
          <Text variant="muted">Last refreshed {refreshed.toLocaleString()}</Text>
        </Flex>
        <Page initialTicket={location.state?.ticketId} key={Page === TicketAnalytics ? params.toString() : location.state?.ticketId ? location.key : section.id} filterKey={params.toString()} rows={rows} refresh={refresh} refreshed={refreshed} />
      </>}
    </Box>
  );
}
