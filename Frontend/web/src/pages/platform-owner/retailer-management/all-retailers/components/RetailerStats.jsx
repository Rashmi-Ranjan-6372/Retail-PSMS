import { Grid, Flex, Box, Skeleton, Text } from "@chakra-ui/react";
import {
  FaStore,
  FaCheckCircle,
  FaPauseCircle,
  FaExclamationTriangle,
} from "react-icons/fa";

import { StatCard } from "../../../../../components/common";
import { colors } from "../../../../../styles/common/colors";
import { spacing } from "../../../../../styles/common/spacing";
import {
  getStatCardStyle,
  getStatIconStyle,
  statContent,
  statIcon,
  statTitle,
  statValue,
} from "../../../../../styles/components/cards";

const statItems = [
  {
    key: "total",
    label: "Total Retailers",
    icon: FaStore,
    color: colors.roseAccent,
    background: colors.roseTint,
  },
  {
    key: "active",
    label: "Active Retailers",
    icon: FaCheckCircle,
    color: colors.primaryDark,
    background: colors.mintTint,
  },
  {
    key: "inactive",
    label: "Inactive Retailers",
    icon: FaPauseCircle,
    color: colors.violetAccent,
    background: colors.violetTint,
  },
  {
    key: "expired",
    label: "Expired Subscriptions",
    icon: FaExclamationTriangle,
    color: colors.warningDark,
    background: colors.amberTint,
  },
];

const RetailerStats = ({ stats = {}, loading = false }) => {
  return (
    <Grid
      templateColumns={{
        base: "1fr",
        sm: "repeat(2, 1fr)",
        xl: "repeat(4, 1fr)",
      }}
      gap={{ base: spacing.md, lg: spacing.lg }}
      mb={spacing.xxl}
    >
      {statItems.map((item, index) => {
        const Icon = item.icon;

        return (
          <StatCard
            key={item.key}
            sx={getStatCardStyle({
              accentColor: item.color,
              accentBackground: item.background,
              animationDelay: `${index * 70}ms`,
            })}
          >
            <Flex sx={statContent}>
              <Box minW="0">
                <Text sx={statTitle}>{item.label}</Text>

                {loading ? (
                  <Skeleton width="3rem" height="1.5rem" borderRadius="md" />
                ) : (
                  <Text sx={{ ...statValue, color: item.color }}>
                    {stats[item.key] ?? 0}
                  </Text>
                )}
              </Box>

              <Flex
                sx={{
                  ...statIcon,
                  ...getStatIconStyle(item.color, item.background),
                }}
              >
                <Icon size={21} />
              </Flex>
            </Flex>
          </StatCard>
        );
      })}
    </Grid>
  );
};

export default RetailerStats;
