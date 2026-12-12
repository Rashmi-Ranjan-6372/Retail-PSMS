import { SimpleGrid } from "@chakra-ui/react";
import { Alert, FilterSection, SearchFilter, StatusFilter, TextInput } from "../../../../components/common";
import { spacing } from "../../../../styles/common/spacing";
import { dateRange } from "../../../../utils/reporting";

const presets = ["Today", "Yesterday", "Last 7 days", "Last 30 days"];

export default function ReportFilters({ report, filters, update, statuses, reset }) {
  const { from, to } = filters;
  const range = presets.find(key => {
    const dates = dateRange(key);
    return dates.from === from && dates.to === to;
  }) ?? (from || to ? "Custom dates" : "");
  const field = key => ({
    value: filters[key], onChange: e => update({ [key]: e.target.value }),
  });
  const status = report.columns.status;
  const dated = Boolean(report.columns.date);
  return (
    <FilterSection mb={spacing.xl} activeFilterCount={[filters.query.trim(), filters.status, range].filter(Boolean).length}
      onReset={reset}>
      <SimpleGrid columns={{ base: 1, md: 2, xl: dated ? 5 : 2 }} gap={spacing.md}>
        <SearchFilter label="Search" placeholder="Search records" {...field("query")} />
        <StatusFilter label={status} {...field("status")} options={[
          { label: "All", value: "" }, ...statuses.map(value => ({ label: value, value })),
        ]} />
        {dated && <>
          <StatusFilter label="Date range" value={range} options={[
            { value: "", label: "All dates" }, ...presets.map(value => ({ value, label: value })),
            { value: "Custom dates", label: "Custom dates" },
          ]} onChange={e => {
            const value = e.target.value;
            if (value === "Custom dates") {
              e.target.closest("section")?.querySelector('input[type="date"]')?.focus();
            } else update(value ? dateRange(value) : { from: "", to: "" });
          }} />
          <TextInput type="date" label="From" {...field("from")} />
          <TextInput type="date" label="Through" {...field("to")} />
        </>}
      </SimpleGrid>
      {from && to && from > to && <Alert status="warning" mt={spacing.md}>Choose an end date on or after the start date.</Alert>}
    </FilterSection>
  );
}
