import { Grid, Flex, Box, Skeleton, Text } from "@chakra-ui/react";
import { FaCheckCircle, FaPauseCircle } from "react-icons/fa";

import StatCard from "../../../components/common/cards/StatCard";
import { colors } from "../../../styles/common/colors";
import { spacing } from "../../../styles/common/spacing";
import {
  getStatCardStyle,
  getStatIconStyle,
  statContent,
  statIcon,
  statTitle,
  statValue,
} from "../../../styles/components/cards";

const RecordStats = ({
  stats = {},
  loading = false,
  title,
  icon,
  extra,
  labels = {},
}) => {
  const statItems = [
    {
      key: "total",
      label: `Total ${title}`,
      icon,
      color: colors.roseAccent,
      background: colors.roseTint,
    },
    {
      key: "active",
      label: labels.active ?? `Active ${title}`,
      icon: FaCheckCircle,
      color: colors.primaryDark,
      background: colors.mintTint,
    },
    {
      key: "inactive",
      label: labels.inactive ?? `Inactive ${title}`,
      icon: FaPauseCircle,
      color: colors.violetAccent,
      background: colors.violetTint,
    },
    {
      ...extra,
      color: colors.warningDark,
      background: colors.amberTint,
    },
  ];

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

export default RecordStats;
