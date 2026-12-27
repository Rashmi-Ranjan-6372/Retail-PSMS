import { Box, Grid } from "@chakra-ui/react";
import { FaHistory } from "react-icons/fa";
import { panels } from "../../../styles/components/layout/dashboardPanels";
import {
  DashboardPanel,
  PageHeader,
  PageNavigation,
} from "../../../components/common";
import MyProfile from "./MyProfile";
import ChangePassword from "./ChangePassword";
import MyActivity from "./MyActivity";
import NotificationPreferences from "./NotificationPreferences";

const pages = {
  "/account/profile": MyProfile,
  "/account/change-password": ChangePassword,
  "/account/activity": MyActivity,
  "/account/notifications": NotificationPreferences,
};

export default function Account({ item }) {
  const Page = pages[item.path];
  return (
    <Box w="100%" maxW={Page === MyProfile || Page === NotificationPreferences ? "none" : "56rem"}>
      <PageNavigation
        fallback={
          item.path === "/account/profile" ? "/dashboard" : "/account/profile"
        }
      />
      <PageHeader title={item.label} />
      {Page === MyProfile ? (
        <Grid sx={panels.grid}>
          <MyProfile />
          <ChangePassword />
          <NotificationPreferences />
          <DashboardPanel icon={FaHistory} title="My Activity" tone="blue">
            <Box maxH="22rem" overflowY="auto">
              <MyActivity />
            </Box>
          </DashboardPanel>
        </Grid>
      ) : (
        <Page />
      )}
    </Box>
  );
}
