import { Box, Flex, SimpleGrid } from "@chakra-ui/react";
import {
  FaChartPie,
  FaCheckCircle,
  FaLayerGroup,
  FaList,
} from "react-icons/fa";
import StatValue from "./StatValue";
import StatCard from "../cards/StatCard";
import Text from "../typography/Text";
import { spacing } from "../../../styles/common/spacing";
import { summaryPalette } from "../../../styles/components/layout/dashboardPanels";
import {
  getStatCardStyle,
  getStatIconStyle,
  statContent,
  statIcon,
  statTitle,
  statValue,
} from "../../../styles/components/cards";

// Let the last row fill the available width when five cards cannot fit side by side.
const fiveCardLayout = {
  display: "flex",
  flexWrap: "wrap",
  "& > *": {
    flex: { base: "1 1 100%", sm: "1 1 180px" },
    containerType: "inline-size",
    display: "flex",
    alignItems: "center",
  },
  "@container (max-width: 220px)": {
    "& [data-stat-icon]": {
      position: "absolute",
      top: 0,
      right: 0,
      boxSize: "32px",
      borderRadius: "10px",
    },
    "& [data-stat-title]": {
      display: "flex",
      alignItems: "center",
      minH: "32px",
      pr: "36px",
    },
  },
};

const defaultIcons = [FaChartPie, FaCheckCircle, FaLayerGroup, FaList];

export default function SummaryCards({
  stats,
  icons = [],
  columns,
  mb = spacing.xxl,
}) {
  const count = Math.max(1, stats.length);
  const fiveCards = count === 5 && !columns;
  const layout = columns ?? {
    base: 1,
    sm: Math.min(count, 2),
    lg: count === 6 ? 3 : Math.min(count, 4),
    "2xl": count === 6 ? 6 : Math.min(count, 4),
  };

  return (
    <SimpleGrid
      columns={layout}
      sx={fiveCards ? fiveCardLayout : undefined}
      gap={{ base: spacing.md, lg: spacing.lg }}
      mb={mb}
    >
      {stats.map(([title, value], i) => {
        const [accentColor, accentBackground] =
          summaryPalette[i % summaryPalette.length];
        const Icon = icons[i] ?? defaultIcons[i % defaultIcons.length];
        return (
          <StatCard
            key={title}
            sx={getStatCardStyle({
              accentColor,
              accentBackground,
              animationDelay: i * 70 + "ms",
            })}
          >
            <Flex sx={statContent} w="100%" gap={spacing.sm}>
              <Box minW="0">
                <Text data-stat-title="" sx={statTitle}>
                  {title}
                </Text>
                <Text
                  sx={{
                    ...statValue,
                    color: accentColor,
                    ...(fiveCards && {
                      fontSize: "clamp(1rem, 11cqi, 1.875rem)",
                    }),
                  }}
                >
                  <StatValue value={value} />
                </Text>
              </Box>
              <Flex
                data-stat-icon=""
                sx={{
                  ...statIcon,
                  ...getStatIconStyle(accentColor, accentBackground),
                }}
              >
                <Icon size={21} />
              </Flex>
            </Flex>
          </StatCard>
        );
      })}
    </SimpleGrid>
  );
}
