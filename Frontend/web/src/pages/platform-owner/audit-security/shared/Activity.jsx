import { useState } from "react";
import { createPortal } from "react-dom";
import AuditHeader from "./AuditHeader";
import EventActions from "./EventActions";
import ActivityFilters from "./ActivityFilters";
import { Box, Flex, SimpleGrid, Stack } from "@chakra-ui/react";
import {
  AccentButton, AppModal, DataTable, Heading,
  StatCard, StatusBadge, Text,
} from "../../../../components/common";
import { colors } from "../../../../styles/common/colors";
import { spacing } from "../../../../styles/common/spacing";
import { FaClipboardList, FaUsers, FaEnvelope, FaDatabase, FaList, FaHistory, FaTable } from "react-icons/fa";
import {
  getStatCardStyle, getStatIconStyle, statContent, statIcon, statTitle, statValue,
} from "../../../../styles/components/cards";
import { actionOf, categoryOf, filterActivity } from "./activity";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" });

function ActionBadge({ row }) {
  const { label, status } = actionOf(row);
  return <StatusBadge status={status}>{label}</StatusBadge>;
}

const activityColumns = [
  { Header: "Action", accessor: "action", sortValue: row => actionOf(row).label, Cell: row => <ActionBadge row={row} /> },
  { Header: "Event", accessor: "event" },
  { Header: "User", accessor: "actor", Cell: row => row.actor ?? "Account unavailable" },
  { Header: "Date and time", accessor: "timestamp", Cell: row => dateTime.format(new Date(row.timestamp)) },
];

const initialFilters = { query: "", action: "", category: "", from: "", to: "" };

const cardStyles = {
  "Matching events": [FaClipboardList, colors.roseAccent, colors.roseTint],
  "Known users": [FaUsers, colors.primaryDark, colors.mintTint],
  "Platform email": [FaEnvelope, colors.violetAccent, colors.violetTint],
  "Backup schedule": [FaDatabase, colors.warningDark, colors.amberTint],
  Other: [FaList, colors.primary, colors.primaryBg],
};

function ActivityCard({ label, value, index }) {
  const [Icon, accentColor, accentBackground] = cardStyles[label] ?? cardStyles.Other;
  return (
    <StatCard sx={getStatCardStyle({
      accentColor, accentBackground, animationDelay: `${index * 70}ms`,
    })}>
      <Flex sx={statContent} gap={spacing.sm}>
        <Box minW="0">
          <Text sx={statTitle}>{label}</Text>
          <Text sx={{ ...statValue, color: accentColor }}>{value}</Text>
        </Box>
        <Flex aria-hidden="true" sx={{ ...statIcon, ...getStatIconStyle(accentColor, accentBackground) }}>
          <Icon size={21} />
        </Flex>
      </Flex>
    </StatCard>
  );
}

export default function Activity({ rows, report, refreshed, header, notice }) {
  const [filters, setFilters] = useState(initialFilters);
  const [selected, setSelected] = useState(null);
  const [timeline, setTimeline] = useState(false);
  const reset = () => setFilters(initialFilters);
  const actions = [...new Set(rows.map(row => actionOf(row).label))];
  const invalid = filters.from && filters.to && filters.from > filters.to;
  const matches = filterActivity(rows, filters);
  const categories = [...new Set(["Platform email", "Backup schedule", ...rows.map(categoryOf)])];
  const counts = categories.map(category => [
    category, matches.filter(row => categoryOf(row) === category).length,
  ]);
  const users = new Set(matches.map(row => row.actor).filter(Boolean)).size;
  const details = row => <EventActions row={row} onView={setSelected} />;
  const columns = [...activityColumns, { Header: "Actions", accessor: "details", sortable: false, Cell: details }];

  return (
    <Box>
      <AuditHeader {...header} matches={matches} />
      {notice}
      <SimpleGrid mb={spacing.xxl} columns={{ base: 1, sm: 2, xl: 2 + counts.length }} gap={{ base: spacing.md, lg: spacing.lg }}>
        {[["Matching events", matches.length], ["Known users", users], ...counts].map(([label, count], index) => (
          <ActivityCard key={label} label={label} value={invalid ? "—" : count} index={index} />
        ))}
      </SimpleGrid>
      <ActivityFilters filters={filters} setFilters={setFilters} reset={reset}
        categories={categories} actions={actions} invalid={invalid} />
      <Flex justify="space-between" align="center" mb={3} wrap="wrap" gap={2}
        fontSize="sm" color={colors.textSecondary}>
        <Box role="status">{matches.length} of {rows.length} events found</Box>
        <Flex align="center" gap={spacing.md} wrap="wrap">
          <Box>Last refreshed {refreshed.toLocaleString()}</Box>
          {!report && (
            <AccentButton leftIcon={timeline ? <FaTable /> : <FaHistory />}
              sx={{ display: { base: "none", lg: "inline-flex" }, width: "auto", h: "38px", fontSize: "sm" }}
              onClick={() => setTimeline(!timeline)}>
              {timeline ? "Table View" : "Timeline View"}
            </AccentButton>
          )}
        </Flex>
      </Flex>
      {matches.length > 0 && (
        <Stack as="ol" display={{ base: "flex", lg: timeline ? "flex" : "none" }}
          listStyleType="none" spacing={spacing.lg}>
          {matches.map(row => (
            <Box as="li" key={row.id} borderLeftWidth="3px" borderColor={colors.primary} pl={spacing.md}>
              <ActionBadge row={row} />
              <Text fontWeight="semibold">{row.event}</Text>
              <Text variant="muted" overflowWrap="anywhere">
                {row.actor ?? "Account unavailable"} · {dateTime.format(new Date(row.timestamp))}
              </Text>
              {details(row)}
            </Box>
          ))}
        </Stack>
      )}
      {(!timeline || !matches.length) && (
        <Box display={{ base: matches.length ? "none" : "block", lg: "block" }}>
          <DataTable columns={columns} data={matches} emptyMessage="No records available" />
        </Box>
      )}
      {report && createPortal(
        <Box className="activity-print" display="none">
          <style>{`@media print {
            body > #root { display: none !important }
            body > .activity-print { display: block !important; overflow-wrap: anywhere }
            .activity-print article { break-inside: avoid }
          }`}</style>
          <Heading>Security report · Recent settings activity</Heading>
          <Text>Last refreshed {refreshed.toLocaleString()} · Local time</Text>
          <Text>{matches.length} matches from {rows.length} settings events. Only the latest five are available.</Text>
          <Text>Known users · {users}</Text>
          {Object.entries(filters).filter(([, value]) => value.trim()).map(([key, value]) => (
            <Text key={key}>{key === "to" ? "Through" : key} · {value}</Text>
          ))}
          {matches.map(row => (
            <Box as="article" key={row.id} mt={spacing.lg}>
              <Heading variant="card">{row.event}</Heading>
              <Text>{row.actor ?? "Account unavailable"} · {dateTime.format(new Date(row.timestamp))}</Text>
            </Box>
          ))}
        </Box>, document.body
      )}
      {selected && (
        <AppModal title="Event details" isOpen onClose={() => setSelected(null)}>
          <Stack spacing={spacing.md}>
            <Box><ActionBadge row={selected} /></Box>
            <Heading variant="card">{selected.event}</Heading>
            <Text>{categoryOf(selected)} · {selected.actor ?? "Account unavailable"}</Text>
            <Text>{dateTime.format(new Date(selected.timestamp))} (local time)</Text>
            <Text variant="muted">{new Date(selected.timestamp).toISOString()} (UTC)</Text>
          </Stack>
        </AppModal>
      )}
    </Box>
  );
}

