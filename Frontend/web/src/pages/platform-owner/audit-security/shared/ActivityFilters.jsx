import { Flex, SimpleGrid, Stack } from "@chakra-ui/react";
import { CloseIcon } from "@chakra-ui/icons";
import {
  Alert, FilterSection, OutlineButton, SearchFilter, StatusFilter, TextInput,
} from "../../../../components/common";
import { spacing } from "../../../../styles/common/spacing";
import { dateRange } from "./activity";

const presets = ["Today", "Yesterday", "Last 7 days", "Last 30 days"];

const options = (all, values) => [
  { value: "", label: all },
  ...values.map(value => ({ value, label: value })),
];

export default function ActivityFilters({ filters, setFilters, reset, categories, actions, invalid }) {
  const range = presets.find(label => {
    const { from, to } = dateRange(label);
    return filters.from === from && filters.to === to;
  }) ?? (filters.from || filters.to ? "Custom dates" : "");

  const field = key => ({
    value: filters[key],
    onChange: event => setFilters({ ...filters, [key]: event.target.value }),
  });
  const labels = { query: "Search", category: "Category", action: "Action", from: "From", to: "Through" };
  const active = Object.keys(labels).filter(key => filters[key].trim());

  return (
    <FilterSection mb={spacing.xl} activeFilterCount={active.length} onReset={reset}>
      <Stack spacing={spacing.md}>
        <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} gap={spacing.md}>
          <SearchFilter type="search" label="Search" placeholder="Event or user" {...field("query")} />
          <StatusFilter label="Category" {...field("category")} options={options("All categories", categories)} />
          <StatusFilter label="Action" {...field("action")} options={options("All actions", actions)} />
          <StatusFilter label="Date range" value={range}
            options={options("All dates", range === "Custom dates" ? [...presets, range] : presets)}
            onChange={({ target: { value } }) => {
              const dates = value ? dateRange(value) : { from: "", to: "" };
              setFilters({ ...filters, ...dates });
            }} />
          <TextInput type="date" label="From" {...field("from")} />
          <TextInput type="date" label="Through" {...field("to")} />
        </SimpleGrid>
        {active.length > 0 && (
          <Flex wrap="wrap" gap={spacing.sm} role="group" aria-label="Applied filters">
            {active.map(key => (
              <OutlineButton key={key} size="sm" rightIcon={<CloseIcon boxSize={2} />}
                aria-label={`Remove ${labels[key]} filter ${filters[key]}`}
                sx={{ width: "auto", h: "auto", borderRadius: "full", maxW: "100%", whiteSpace: "normal", overflowWrap: "anywhere", height: "auto", py: spacing.sm }}
                onClick={() => setFilters({ ...filters, [key]: "" })}>
                {labels[key]} · {filters[key]}
              </OutlineButton>
            ))}
          </Flex>
        )}
        {invalid && <Alert status="warning">Choose an end date on or after the start date.</Alert>}
      </Stack>
    </FilterSection>
  );
}
