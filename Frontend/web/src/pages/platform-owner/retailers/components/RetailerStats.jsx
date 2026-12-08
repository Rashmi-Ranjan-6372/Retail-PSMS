import { Grid, Flex, Box, Text } from "@chakra-ui/react";
import {
  FaStore,
  FaCheckCircle,
  FaPauseCircle,
  FaExclamationTriangle,
} from "react-icons/fa";

import { StatCard } from "../../../../components/common";

const statItems = [
  {
    key: "total",
    label: "Total Retailers",
    icon: FaStore,
    color: "#0F766E",
    background: "#CCFBF1",
  },
  {
    key: "active",
    label: "Active Retailers",
    icon: FaCheckCircle,
    color: "#15803D",
    background: "#DCFCE7",
  },
  {
    key: "inactive",
    label: "Inactive Retailers",
    icon: FaPauseCircle,
    color: "#B45309",
    background: "#FEF3C7",
  },
  {
    key: "expired",
    label: "Expired Subscriptions",
    icon: FaExclamationTriangle,
    color: "#B91C1C",
    background: "#FEE2E2",
  },
];

const RetailerStats = ({ stats = {} }) => {
  return (
    <Grid
      templateColumns={{
        base: "1fr",
        sm: "repeat(2, 1fr)",
        xl: "repeat(4, 1fr)",
      }}
      gap={4}
      mb={6}
    >
      {statItems.map((item) => {
        const Icon = item.icon;

        return (
          <StatCard
            key={item.key}
            sx={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: "12px",
              padding: 5,
              boxShadow: "sm",
            }}
          >
            <Flex justify="space-between" align="center">
              <Box>
                <Text fontSize="sm" color="gray.500" fontWeight="500" mb={2}>
                  {item.label}
                </Text>

                <Text fontSize="2xl" fontWeight="700" color="#16324F">
                  {stats[item.key] ?? 0}
                </Text>
              </Box>

              <Flex
                align="center"
                justify="center"
                boxSize="46px"
                borderRadius="12px"
                background={item.background}
                color={item.color}
              >
                <Icon size={20} />
              </Flex>
            </Flex>
          </StatCard>
        );
      })}
    </Grid>
  );
};

export default RetailerStats;
