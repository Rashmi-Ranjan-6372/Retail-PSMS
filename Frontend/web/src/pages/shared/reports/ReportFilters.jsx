import { SimpleGrid } from "@chakra-ui/react";
import {
  Alert,
  FilterSection,
  SearchFilter,
  StatusFilter,
  TextInput,
} from "../../../components/common";
import { spacing } from "../../../styles/common/spacing";
import { dateRange } from "../../../utils/reporting";

const presets = [
  "Today",
  "Yesterday",
  "Last 7 days",
  "Last 30 days",
  "This month",
  "Last month",
];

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
  const fieldCount =
    1 +
    [branches, status, dated].filter(Boolean).length +
    (dated && range === "Custom dates" ? 2 : 0);
  const layout = report.paymentMethods
    ? {
        gridAutoFlow: "column",
        gridAutoColumns: "minmax(11rem, 1fr)",
        overflowX: "auto",
        py: 3,
        px: 1,
      }
    : {
        columns: {
          base: 1,
          sm: Math.min(fieldCount, 2),
          lg: Math.min(fieldCount, 3),
          xl: Math.min(fieldCount, 5),
        },
      };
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
      <SimpleGrid {...layout} gap={spacing.md}>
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
          <>
            <StatusFilter
              label={dated + " range"}
              value={range}
              options={[
                { value: "", label: "All dates" },
                ...presets.map((value) => ({ value, label: value })),
                { value: "Custom dates", label: "Custom dates" },
              ]}
              onChange={(e) => {
                const value = e.target.value;
                const dates = presets.includes(value)
                  ? dateRange(value)
                  : { from: "", to: "" };
                update({ range: value, ...dates });
              }}
            />
            {range === "Custom dates" && (
              <>
                <TextInput
                  type="date"
                  label="From"
                  max={to || undefined}
                  {...field("from")}
                />
                <TextInput
                  type="date"
                  label="Through"
                  min={from || undefined}
                  {...field("to")}
                />
              </>
            )}
          </>
        )}
      </SimpleGrid>
      {from && to && from > to && (
        <Alert status="warning" mt={spacing.md}>
          Choose an end date on or after the start date.
        </Alert>
      )}
    </FilterSection>
  );
}
