import { Box, Flex, Grid } from "@chakra-ui/react";
import { FaCheckCircle, FaCreditCard, FaLayerGroup, FaPauseCircle } from "react-icons/fa";
import { StatCard, Text } from "../../../../../components/common";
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

const SubscriptionPlanStats = ({ plans }) => {
  const stats = [
    { key: "total", label: "Total Plans", value: plans.length, icon: FaCreditCard, color: colors.roseAccent, tint: colors.roseTint },
    { key: "active", label: "Active Plans", value: plans.filter((plan) => plan.is_active).length, icon: FaCheckCircle, color: colors.primaryDark, tint: colors.mintTint },
    { key: "inactive", label: "Inactive Plans", value: plans.filter((plan) => !plan.is_active).length, icon: FaPauseCircle, color: colors.warningDark, tint: colors.amberTint },
    { key: "types", label: "Plan Types", value: new Set(plans.map((plan) => plan.plan_type)).size, icon: FaLayerGroup, color: colors.violetAccent, tint: colors.violetTint },
  ];

  return (
    <Grid
      templateColumns={{ base: "1fr", sm: "repeat(2, minmax(0, 1fr))", xl: "repeat(4, minmax(0, 1fr))" }}
      gap={{ base: spacing.md, lg: spacing.lg }}
      mb={spacing.xxl}
    >
      {stats.map((item, index) => {
        const Icon = item.icon;
        return (
          <StatCard
            key={item.key}
            sx={getStatCardStyle({ accentColor: item.color, accentBackground: item.tint, animationDelay: `${index * 70}ms` })}
          >
            <Flex sx={statContent}>
              <Box minW="0">
                <Text sx={statTitle}>{item.label}</Text>
                <Text sx={{ ...statValue, color: item.color }}>{item.value}</Text>
              </Box>
              <Flex sx={{ ...statIcon, ...getStatIconStyle(item.color, item.tint) }}>
                <Icon size={21} />
              </Flex>
            </Flex>
          </StatCard>
        );
      })}
    </Grid>
  );
};

export default SubscriptionPlanStats;
