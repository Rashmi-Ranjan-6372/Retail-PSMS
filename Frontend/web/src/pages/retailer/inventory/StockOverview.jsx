import { tableDate } from "../../../components/common/table/presentation";
import StockLevel from "../../../components/common/table/StockLevel";
import ExpiryBadge from "../../../components/common/badges/ExpiryBadge";
import { Box, Flex, Grid, Icon, Text } from "@chakra-ui/react";
import { FiAlertTriangle, FiBox, FiCheckCircle, FiLayers, FiPieChart } from "react-icons/fi";
import { colors } from "../../../styles/common/colors";
import { ReportChart } from "../../shared/reports/ReportSummary";
import QuickReorder from "./QuickReorder";

const surface = {
  bg: colors.glass, border: "1px solid", borderColor: colors.glassBorderStrong,
  rounded: "2xl", shadow: "sm", minW: 0,
};

const metrics = [
  [FiBox, "teal"], [FiLayers, "blue"], [FiCheckCircle, "green"], [FiAlertTriangle, "orange"],
];

export function StockSummary({ stats }) {
  return (
    <Grid templateColumns={{ base: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" }}
      gap={{ base: 2, md: 3 }} mb={4}>
      {stats.map(([label, value], index) => {
        const [icon, tone] = metrics[index];
        return (
          <Flex key={label} sx={surface} p={{ base: 3, md: 4 }} gap={3} align="center" wrap="wrap">
            <Flex boxSize={9} rounded="xl" align="center" justify="center"
              bg={tone + ".50"} color={tone + ".700"}
              _dark={{ bg: tone + ".900", color: tone + ".200" }}>
              <Icon as={icon} boxSize={5} aria-hidden />
            </Flex>
            <Box flex="1 1 6rem" minW={0} overflowWrap="anywhere">
              <Text fontSize="xs" fontWeight="semibold" color={colors.textSecondary}>{label}</Text>
              <Text fontSize="xl" fontWeight="bold" fontVariantNumeric="tabular-nums">
                {value.toLocaleString("en-IN")}
              </Text>
            </Box>
          </Flex>
        );
      })}
    </Grid>
  );
}

export function AvailabilityChart({ rows, ...props }) {
  const available = rows.filter(row => row.available_qty > 0).length;
  const percent = available * 100 / rows.length;
  return (
    <Box as="details" sx={surface} mb={4}>
      <Box as="summary" cursor="pointer" p={3} fontSize="sm" fontWeight="semibold">
        <Icon as={FiPieChart} mx={2} verticalAlign="middle" color={colors.textAccent} />
        Availability chart
        <Text as="span" ml={3} fontSize="xs" color={colors.textSecondary}>
          {available} in stock · {rows.length - available} out of stock
        </Text>
        <Flex mt={2} rounded="full" overflow="hidden" h="5px" bg="orange.400" aria-hidden>
          <Box w={percent + "%"} bg="teal.400" />
        </Flex>
      </Box>
      <ReportChart rows={rows} {...props} />
    </Box>
  );
}

export function StockResults({ children }) {
  return (
    <Box sx={surface} p={{ base: 3, md: 4 }}>
      <Text as="h2" fontWeight="bold" mb={1}>Stock by product and branch</Text>
      {children}
    </Box>
  );
}

export function StockAlerts({ children }) {
  return <QuickReorder collapseWhenEmpty>{children}</QuickReorder>;
}

export function BatchNumbers({ row }) {
  return <Text fontFamily="mono" fontSize="inherit" maxW="18rem"
    whiteSpace="normal" overflowWrap="anywhere">{row.batch_no}</Text>;
}

export function BatchExpiry({ row }) {
  return <Flex direction="column" gap={1} align="start">
    <time dateTime={row.date}>{tableDate(row.date)}</time>
    {row.status !== "Expired" && <ExpiryBadge days={row.days} />}
  </Flex>;
}

export function AvailableUnits({ row }) {
  const expired = row.status === "Expired";
  return (
    <StockLevel available={expired ? 0 : row.available_qty} total={row.quantity} low={row.status === "Low stock"}>
      {expired && <Text as="span" fontSize="xs" display="block">{row.available_qty} expired</Text>}
    </StockLevel>
  );
}
