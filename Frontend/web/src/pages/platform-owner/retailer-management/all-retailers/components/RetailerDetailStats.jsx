import { Box, Flex, Grid, Icon } from "@chakra-ui/react";
import { FaBoxOpen, FaBuilding, FaUsers } from "react-icons/fa";
import { StatCard, Text } from "../../../../../components/common";
import { colors } from "../../../../../styles/common/colors";
import {
  getStatCardStyle,
  getStatIconStyle,
  statContent,
  statIcon,
  statTitle,
  statValue,
} from "../../../../../styles/components/cards";

const createDetailStats = (retailer, branchCount, activeBranchCount, availableStock) => [
  {
    label: "Branches",
    value: `${branchCount}${retailer.max_branches ? ` / ${retailer.max_branches}` : ""}`,
    icon: FaBuilding,
    color: colors.primary,
    tint: colors.mintTint,
  },
  {
    label: "Active branches",
    value: activeBranchCount,
    icon: FaBuilding,
    color: colors.success,
    tint: colors.successBg,
  },
  {
    label: "Users",
    value: `${retailer.current_users ?? 0}${retailer.max_users ? ` / ${retailer.max_users}` : ""}`,
    icon: FaUsers,
    color: colors.violetAccent,
    tint: colors.violetTint,
  },
  {
    label: "Available stock",
    value: availableStock.toLocaleString(),
    icon: FaBoxOpen,
    color: colors.warningDark,
    tint: colors.amberTint,
  },
];

const RetailerDetailStats = ({ retailer, branchCount, activeBranchCount, availableStock }) => (
  <Grid
    templateColumns={{ base: "1fr", sm: "repeat(2, 1fr)", xl: "repeat(4, 1fr)" }}
    gap={4}
    mb={6}
  >
    {createDetailStats(retailer, branchCount, activeBranchCount, availableStock).map(
      (stat, index) => (
        <StatCard
          key={stat.label}
          sx={getStatCardStyle({
            accentColor: stat.color,
            accentBackground: stat.tint,
            animationDelay: `${index * 65}ms`,
          })}
        >
          <Flex sx={statContent} align="center">
            <Box>
              <Text sx={statTitle}>{stat.label}</Text>
              <Text sx={{ ...statValue, color: stat.color }}>{stat.value}</Text>
            </Box>
            <Flex sx={{ ...statIcon, ...getStatIconStyle(stat.color, stat.tint) }}>
              <Icon as={stat.icon} boxSize={5} />
            </Flex>
          </Flex>
        </StatCard>
      ),
    )}
  </Grid>
);

export default RetailerDetailStats;
