import { Flex } from "@chakra-ui/react";
import StatusBadge from "../badges/StatusBadge";
import { dailyChange } from "./comparison";

export default function DailyComparison({ chart, format = (value) => value }) {
  const change = dailyChange(chart);
  if (!change) return null;
  const { current, previous, percent } = change;
  const tone =
    percent === null || percent === 0
      ? "info"
      : percent > 0
        ? "success"
        : "danger";
  return (
    <Flex align="center" wrap="wrap" gap={2} mt={2} fontSize="sm">
      <StatusBadge status={tone} textTransform="none">
        {percent === null
          ? "From zero"
          : percent.toLocaleString("en-IN", {
              maximumFractionDigits: 1,
              signDisplay: "exceptZero",
            }) + "%"}
      </StatusBadge>
      <span>
        {current.label} · {format(current.value)} vs {previous.label} ·{" "}
        {format(previous.value)}
      </span>
    </Flex>
  );
}
