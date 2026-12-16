import { Box, Flex, SimpleGrid } from "@chakra-ui/react";
import { FaChartPie, FaCheckCircle, FaLayerGroup, FaList } from "react-icons/fa";
import StatCard from "../cards/StatCard";
import Text from "../typography/Text";
import { spacing } from "../../../styles/common/spacing";
import { summaryPalette } from "../../../styles/components/layout/dashboardPanels";
import { getStatCardStyle, getStatIconStyle, statContent, statIcon, statTitle, statValue } from "../../../styles/components/cards";

const defaultIcons = [FaChartPie, FaCheckCircle, FaLayerGroup, FaList];

export default function SummaryCards({ stats, icons = [] }) {
  return (
    <SimpleGrid columns={{ base: 1, sm: 2, lg: stats.length === 6 ? 3 : 4, "2xl": stats.length === 6 ? 6 : 4 }} gap={{ base: spacing.md, lg: spacing.lg }} mb={spacing.xxl}>
      {stats.map(([title, value], i) => {
        const [accentColor, accentBackground] = summaryPalette[i % summaryPalette.length];
        const Icon = icons[i] ?? defaultIcons[i % defaultIcons.length];
        return (
          <StatCard key={title} sx={getStatCardStyle({ accentColor, accentBackground, animationDelay: i * 70 + "ms" })}>
            <Flex sx={statContent} gap={spacing.sm}>
              <Box minW="0">
                <Text sx={statTitle}>{title}</Text>
                <Text sx={{ ...statValue, color: accentColor, overflowWrap: "anywhere" }}>{value}</Text>
              </Box>
              <Flex sx={{ ...statIcon, ...getStatIconStyle(accentColor, accentBackground) }}>
                <Icon size={21} />
              </Flex>
            </Flex>
          </StatCard>
        );
      })}
    </SimpleGrid>
  );
}
