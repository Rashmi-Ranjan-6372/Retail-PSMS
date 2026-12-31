import SelectInput from "../../../components/common/inputs/SelectInput";
import { tableDate } from "../../../components/common/table/presentation";
import { colors } from "../../../styles/common/colors";
import { Box, Flex, SimpleGrid, Text } from "@chakra-ui/react";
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

export default function FinancialPeriod({ summary, onChange, picker }) {
  const year = summary.years.find(row => row.id === summary.selected);
  const balances = year && (
    <SimpleGrid columns={{ base: 1, md: 2, xl: 4 }} gap={4} mt={4} fontVariantNumeric="tabular-nums">
      <Balance title="Customer receivables" field="receivable" summary={summary} />
      <Balance title="Supplier payables" field="payable" summary={summary} />
      <Comparison title="Posted sales" field="sales" summary={summary} />
      <Comparison title="Posted purchases" field="purchases" summary={summary} />
    </SimpleGrid>
  );
  return (
    <Box borderWidth="1px" borderRadius="xl" p={4} mb={4}>
      <Flex align="center" gap={4} wrap="wrap" direction={picker ? { base: "column", lg: "row" } : "row"}>
        {picker}
        <Box w={{ base: "full", lg: "21rem" }} maxW="full">
          <SelectInput id="report-year" label="Financial year" value={year?.id ?? "all"}
            onChange={event => onChange(event.target.value)}>
            <option value="all">All dates</option>
            {summary.years.map(row => (
              <option key={row.id} value={row.id}>
                {row.name}{row.branch_id ? " · Branch" : " · Retailer"}{row.closed_at ? " · Closed" : ""}
              </option>
            ))}
          </SelectInput>
        </Box>
        {year && !picker && <Text fontSize="sm">{tableDate(year.start_date)} – {tableDate(year.end_date)} · Full year across all accounts in scope</Text>}
      </Flex>
      {picker && year ? (
        <Box as="details" mt={3} pt={3} borderTopWidth="1px" borderColor={colors.borderLight}>
          <Box as="summary" cursor="pointer" fontSize="sm" fontWeight="semibold" color={colors.textAccent}>
            All accounts · {tableDate(year.start_date)} – {tableDate(year.end_date)}
          </Box>
          {balances}
        </Box>
      ) : balances}
    </Box>
  );
}
