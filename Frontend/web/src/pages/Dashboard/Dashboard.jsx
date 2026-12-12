import { lazy } from "react";
import useAuth from "../../hooks/useAuth";
import { Box, Text, Heading, Flex } from "@chakra-ui/react";

import { dashboard } from "../../styles/components/layout";

const PlatformDashboard = lazy(() => import("../platform-owner/dashboard/PlatformDashboard"));

const Dashboard = () => {
  const { role } = useAuth();
  if (role === "platform_owner") return <PlatformDashboard />;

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
