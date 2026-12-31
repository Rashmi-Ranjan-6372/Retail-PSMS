import { SimpleGrid } from "@chakra-ui/react";
import {
  Alert,
  FilterSection,
  SearchFilter,
  StatusFilter,
  TextInput,
} from "../../../components/common";
import { spacing } from "../../../styles/common/spacing";
import { dateRange, datePresets } from "../../../utils/reporting";

export default function ReportFilters({
  report,
  filters,
  update,
  statuses,
  branches,
  reset,
  action,
}) {
  const { range, from, to } = filters;
  const field = (key) => ({
    value: filters[key],
    onChange: (e) => update({ [key]: e.target.value }),
  });
  const status = !report.fixedStatus && report.columns.status;
  const dated = report.dateLabel || report.columns.date;
  return (
    <FilterSection
      mb={spacing.xl}
      activeFilterCount={
        [
          filters.query.trim(),
          filters.status,
          filters.branch,
          filters.paymentMethod,
          range,
        ].filter(Boolean).length
      }
      onReset={reset}
      action={action}
    >
      <SimpleGrid minChildWidth="min(100%, 13rem)" gap={spacing.md} py={2}>
        <SearchFilter
          label="Search"
          placeholder="Search records"
          {...field("query")}
        />
        {branches && (
          <StatusFilter
            label="Branch"
            {...field("branch")}
            options={[
              { label: "All branches", value: "" },
              ...branches.map((b) => ({ label: b.name, value: String(b.id) })),
            ]}
          />
        )}
        {report.paymentMethods && (
          <StatusFilter
            label="Payment method"
            {...field("paymentMethod")}
            options={[
              { label: "All methods", value: "" },
              ...report.paymentMethods.map((value) => ({
                label: value,
                value,
              })),
            ]}
          />
        )}
        {status && (
          <StatusFilter
            label={status}
            {...field("status")}
            options={[
              { label: "All", value: "" },
              ...statuses.map((value) => ({ label: value, value })),
            ]}
          />
        )}
        {dated && (
          <StatusFilter
            label={dated + " range"}
            value={range}
            options={[
              { value: "", label: "All dates" },
              ...datePresets.map((value) => ({ value, label: value })),
              { value: "Custom dates", label: "Custom dates" },
            ]}
            onChange={(e) => {
              const value = e.target.value;
              const dates = datePresets.includes(value)
                ? dateRange(value)
                : { from: "", to: "" };
              update({ range: value, ...dates });
            }}
          />
        )}
      </SimpleGrid>
      {dated && range === "Custom dates" && (
        <SimpleGrid minChildWidth="min(100%, 13rem)" gap={spacing.md} pt={3}>
          <TextInput type="date" label="From" max={to || undefined} {...field("from")} />
          <TextInput type="date" label="Through" min={from || undefined} {...field("to")} />
        </SimpleGrid>
      )}
      {from && to && from > to && (
        <Alert status="warning" mt={spacing.md}>
          Choose an end date on or after the start date.
        </Alert>
      )}
    </FilterSection>
  );
}
