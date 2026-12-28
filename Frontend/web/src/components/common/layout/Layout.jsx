import { WorkspaceSettings } from "../workspace/Workspace";
import { Suspense, useState } from "react";
import {
  Flex, Box, Center, Spinner, Drawer, DrawerCloseButton, DrawerContent, DrawerOverlay, useMediaQuery,
} from "@chakra-ui/react";
import { breakpoints } from "../../../styles/common/spacing";
import { Outlet } from "react-router-dom";

import Navbar from "./Navbar";
import Sidebar from "./Sidebar";
import { SidebarContext, useSidebarMenu } from "../../../config/navigation/useSidebar";
import useBranding from "../../../pages/shared/branding/useBranding";
import usePageActivity from "../../../pages/shared/account/usePageActivity";
import useNotifications from "../../../pages/shared/notifications/useNotifications";

import {
  layoutWrapper,
  contentWrapper,
  pageWrapper,
  pageContent,
} from "../../../styles/components/layout";


function CompactNavigation({ notifications, branding }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Navbar branding={branding} notifications={notifications} sidebarOpen={open} onToggleSidebar={() => setOpen(true)} />
      <Drawer placement="left" isOpen={open} onClose={close} size="xs">
        <DrawerOverlay />
        <DrawerContent aria-label="Main navigation" maxW="min(20rem, 90vw)">
          <DrawerCloseButton zIndex={101} />
          <Sidebar branding={branding} onNavigate={close} />
        </DrawerContent>
      </Drawer>
    </>
  );
}

const Layout = () => {
  const branding = useBranding();
  const sidebar = useSidebarMenu();
  const activity = usePageActivity(sidebar.menus);
  const notifications = useNotifications();
  const [desktop] = useMediaQuery(`(min-width: ${breakpoints.xl})`, { ssr: false });
  const [docked, setDocked] = useState(true);

  return (
    <SidebarContext.Provider value={sidebar}>
    <WorkspaceSettings activity={activity}>
    <Flex sx={layoutWrapper}>
      {desktop && <Sidebar branding={branding} isOpen={docked} />}
      <Flex sx={contentWrapper}>
        {desktop ? (
          <Navbar branding={branding} notifications={notifications} sidebarOpen={docked} onToggleSidebar={() => setDocked(open => !open)} />
        ) : (
          <CompactNavigation branding={branding} notifications={notifications} />
        )}

        <Box sx={pageWrapper}>
          <Box sx={pageContent}>
            <Suspense fallback={
              <Center minH="60vh" role="status" aria-label="Loading page">
                <Spinner color="teal.500" />
              </Center>
            }>
              <Outlet context={{ notifications, activity, branding }} />
            </Suspense>
          </Box>
        </Box>
      </Flex>
    </Flex>
    </WorkspaceSettings>
    </SidebarContext.Provider>
  );
};

export default Layout;
