import { Box, Flex, HStack, Text, VStack } from "@chakra-ui/react";
import { colors } from "../../../styles/common/colors";

const DonutChart = ({ data = [], centerLabel = "Total", centerValue }) => {
  const total = data.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  let cursor = 0;
  const segments = data.map((item) => {
    const share = total ? ((Number(item.value) || 0) / total) * 100 : 0;
    const segment = `${item.color || colors.primary} ${cursor}% ${cursor + share}%`;
    cursor += share;
    return segment;
  });
  const gradient = total
    ? `conic-gradient(${segments.join(",")})`
    : `conic-gradient(${colors.borderLight} 0% 100%)`;

  return (
    <Flex direction={{ base: "column", sm: "row" }} align="center" justify="center" gap={7} py={3}>
      <Flex
        position="relative"
        boxSize="190px"
        flexShrink={0}
        align="center"
        justify="center"
        borderRadius="full"
        bg={gradient}
        role="img"
        aria-label={`${centerLabel}: ${centerValue ?? total}`}
        sx={{ "&::before": { content: '""', position: "absolute", inset: "22px", borderRadius: "full", bg: colors.surface, boxShadow: "inset 0 1px 8px rgba(15,23,42,.08)" } }}
      >
        <VStack position="relative" spacing={0}>
          <Text fontSize="xs" color={colors.textSecondary}>{centerLabel}</Text>
          <Text fontSize="2xl" fontWeight="800" color={colors.textPrimary}>{centerValue ?? total}</Text>
        </VStack>
      </Flex>
      <VStack align="stretch" spacing={3} minW={{ base: "full", sm: "180px" }}>
        {data.map((item) => (
          <HStack key={item.label} justify="space-between" spacing={5}>
            <HStack minW="0" spacing={2}>
              <Box boxSize={3} flexShrink={0} borderRadius="full" bg={item.color || colors.primary} />
              <Text fontSize="sm" color={colors.textSecondary} noOfLines={1}>{item.label}</Text>
            </HStack>
            <Text fontSize="sm" fontWeight="700" color={colors.textPrimary}>
              {item.value} <Box as="span" color={colors.textMuted} fontWeight="500">({total ? Math.round((item.value / total) * 100) : 0}%)</Box>
            </Text>
          </HStack>
        ))}
        {!data.length && <Text color={colors.textSecondary}>No subscription plan data.</Text>}
      </VStack>
    </Flex>
  );
};

export default DonutChart;
