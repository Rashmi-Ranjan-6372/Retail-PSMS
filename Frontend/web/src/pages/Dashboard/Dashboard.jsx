import { Box, Text, Heading, Flex } from "@chakra-ui/react";

import { dashboard } from "../../styles/components/layout";

const Dashboard = () => {
  return (
    <Box sx={dashboard.dashboardWrapper}>
      <Flex sx={dashboard.dashboardHeader}>
        <Box>
          <Heading sx={dashboard.dashboardTitle}>Dashboard</Heading>

          <Text sx={dashboard.dashboardSubtitle}>Welcome back 👋</Text>
        </Box>
      </Flex>
    </Box>
  );
};

export default Dashboard;
