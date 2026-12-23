import { Box, Flex, Select, SimpleGrid, Text } from "@chakra-ui/react";
import { money } from "../../shared/reports/metrics";

function Balance({ title, field, summary }) {
  return (
    <Box>
      <Text fontSize="sm" fontWeight="bold">{title}</Text>
      <Text fontSize="sm">Opening {money(summary.opening[field])}</Text>
      <Text fontSize="sm">Closing {money(summary.closing[field])}</Text>
    </Box>
  );
}

function Comparison({ title, field, summary }) {
  const { current, previous } = summary;
  const change = previous && current[field] - previous[field];
  return (
    <Box>
      <Text fontSize="sm" fontWeight="bold">{title} · {money(current[field])}</Text>
      {previous ? (
        <>
          <Text fontSize="sm">{previous.name} · {money(previous[field])}</Text>
          <Text fontSize="sm">Change {change > 0 ? "+" : ""}{money(change)}</Text>
        </>
      ) : <Text fontSize="sm">No adjacent previous year</Text>}
    </Box>
  );
}

export default function FinancialPeriod({ summary, onChange }) {
  const year = summary.years.find(row => row.id === summary.selected);
  return (
    <Box borderWidth="1px" borderRadius="xl" p={4} mb={4}>
      <Flex align="center" gap={4} wrap="wrap">
        <Text as="label" htmlFor="report-year" fontSize="sm" fontWeight="bold">Financial year</Text>
        <Select id="report-year" maxW="20rem" value={year?.id ?? "all"}
          onChange={event => onChange(event.target.value)}>
          <option value="all">All dates</option>
          {summary.years.map(row => (
            <option key={row.id} value={row.id}>
              {row.name}{row.branch_id ? " · Branch" : " · Retailer"}{row.closed_at ? " · Closed" : ""}
            </option>
          ))}
        </Select>
        {year && <Text fontSize="sm">{year.start_date} – {year.end_date} · Full year across all accounts in scope</Text>}
      </Flex>
      {year && (
        <SimpleGrid columns={{ base: 1, md: 2, xl: 4 }} spacing={4} mt={4}>
          <Balance title="Customer receivables" field="receivable" summary={summary} />
          <Balance title="Supplier payables" field="payable" summary={summary} />
          <Comparison title="Posted sales" field="sales" summary={summary} />
          <Comparison title="Posted purchases" field="purchases" summary={summary} />
        </SimpleGrid>
      )}
    </Box>
  );
}
