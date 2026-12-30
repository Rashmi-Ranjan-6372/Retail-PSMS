import { Box, Flex, Text } from "@chakra-ui/react";
import { colors } from "../../../styles/common/colors";

const BarChart = ({ data = [], useItemColors = false, color = colors.primary, formatValue = (value) => value }) => {
  const maxValue = Math.max(1, ...data.map((item) => Number(item.value) || 0));

  if (!data.length) {
    return <Flex minH="220px" align="center" justify="center" color={colors.textSecondary}>No data for this period.</Flex>;
  }

  return (
    <Flex align="end" gap={{ base: 2, md: 3 }} h="244px" pt={4} overflowX="auto" pb={2}>
      {data.map((item) => {
        const barColor = useItemColors && item.color ? item.color : color;
        const value = Math.max(0, Number(item.value) || 0);
        const height = value ? Math.max(8, (value / maxValue) * 170) : 2;
        return (
          <Flex key={item.label} direction="column" align="center" justify="end" flex="1" h="100%" minW="3.5rem" gap={2}>
            <Text fontSize="xs" fontWeight="700" color={colors.textPrimary} minH="16px" whiteSpace="nowrap">
              {formatValue(value)}
            </Text>
            <Box
              className="chart-bar"
              role="img"
              aria-label={`${item.label}: ${formatValue(value)}`}
              title={`${item.label}: ${formatValue(value)}`}
              w="full"
              maxW="48px"
              h={`${height}px`}
              borderRadius="10px 10px 4px 4px"
              bg={useItemColors ? barColor : `linear-gradient(180deg, ${color} 0%, ${colors.primaryLight} 100%)`}
              boxShadow={`0 8px 18px ${barColor}30, inset 0 1px 0 rgba(255,255,255,.55)`}
              transition="height .35s ease, filter .2s ease"
              _hover={{ filter: "brightness(1.08)" }}
            />
            <Text fontSize="xs" color={colors.textSecondary} textAlign="center" noOfLines={1} w="full" title={item.label}>
              {item.label}
            </Text>
          </Flex>
        );
      })}
    </Flex>
  );
};

export default BarChart;
