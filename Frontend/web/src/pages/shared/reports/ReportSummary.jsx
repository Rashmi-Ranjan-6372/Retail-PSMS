import { useState } from "react";
import { Flex } from "@chakra-ui/react";
import {
  BarChart,
  DonutChart,
  FormCard,
  Heading,
  OutlineButton,
} from "../../../components/common";
import { colors } from "../../../styles/common/colors";
import { spacing } from "../../../styles/common/spacing";
import {
  panels,
  summaryPalette,
} from "../../../styles/components/layout/dashboardPanels";

export function ReportChart({ rows, label, statusColors }) {
  const [bars, setBars] = useState(false);
  const groups = new Map();
  for (const row of rows)
    groups.set(row.status, (groups.get(row.status) ?? 0) + 1);
  const data = Array.from(groups, ([label, value], i) => ({
    label,
    value,
    color:
      colors[statusColors?.[label]] ??
      summaryPalette[i % summaryPalette.length][0],
  }));
  return (
    <FormCard sx={{ mb: spacing.xl }}>
      <Flex align="center" justify="space-between" gap={spacing.sm} wrap="wrap">
        <Heading as="h2">Records by {label.toLowerCase()}</Heading>
        <OutlineButton sx={panels.compactButton} onClick={() => setBars(!bars)}>
          {bars ? "Donut chart" : "Bar chart"}
        </OutlineButton>
      </Flex>
      {bars ? (
        <BarChart data={data} useItemColors={Boolean(statusColors)} />
      ) : (
        <DonutChart data={data} />
      )}
    </FormCard>
  );
}
