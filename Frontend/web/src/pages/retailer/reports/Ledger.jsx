import { Box, Flex, Icon, SimpleGrid, Text } from "@chakra-ui/react";
import { FiBookOpen, FiCheckCircle, FiClock, FiLayers, FiTag } from "react-icons/fi";
import { colors } from "../../../styles/common/colors";
import { ReportChart } from "../../shared/reports/ReportSummary";

const metrics = {
  Records: [FiBookOpen, colors.textAccent, colors.primaryBg],
  Paid: [FiCheckCircle, colors.textSuccess, colors.successBg],
  Due: [FiClock, colors.textWarningDark, colors.warningBg],
  Quantity: [FiLayers, colors.textAccent, colors.primaryBg],
};

export function LedgerSummary({ stats }) {
  return (
    <SimpleGrid columns={{ base: 1, sm: 2, lg: stats.length }} gap={3} mb={5}>
      {stats.map(([label, value]) => {
        const [icon, color, bg] = metrics[label] ?? [FiTag, colors.textInfo, colors.infoBg];
        return (
          <Flex key={label} align="center" gap={3} p={4} rounded="xl"
            bg={colors.backgroundLight} borderWidth="1px" borderColor={colors.borderLight}>
            <Flex boxSize={10} shrink={0} align="center" justify="center" rounded="xl" bg={bg}>
              <Icon as={icon} color={color} boxSize={5} aria-hidden />
            </Flex>
            <Box minW={0}>
              <Text fontSize="sm" color={colors.textSecondary}>{label}</Text>
              <Text fontWeight="bold" fontSize="xl" fontVariantNumeric="tabular-nums"
                overflowWrap="anywhere" color={colors.textPrimary}>{value}</Text>
            </Box>
          </Flex>
        );
      })}
    </SimpleGrid>
  );
}

export function LedgerChart(props) {
  return (
    <Box as="details" mb={4}>
      <Box as="summary" cursor="pointer" fontWeight="semibold" fontSize="sm"
        color={colors.textAccent} mb={2}>Stock movements by transaction type</Box>
      <ReportChart {...props} />
    </Box>
  );
}
