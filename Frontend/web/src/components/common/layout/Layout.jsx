import { useState } from "react";
import {
  Flex, Box, Drawer, DrawerCloseButton, DrawerContent, DrawerOverlay, useMediaQuery,
} from "@chakra-ui/react";
import { breakpoints } from "../../../styles/common/spacing";
import { Outlet } from "react-router-dom";

import Navbar from "./Navbar";
import Sidebar from "./Sidebar";
import usePageActivity from "../../../hooks/usePageActivity";
import useNotifications from "../../../hooks/useNotifications";

import {
  layoutWrapper,
  contentWrapper,
  pageWrapper,
  pageContent,
} from "../../../styles/components/layout";

import {
  pageBackground,
  blobOne,
  blobTwo,
} from "../../../styles/common/background";


function CompactNavigation({ notifications }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Navbar notifications={notifications} sidebarOpen={open} onToggleSidebar={() => setOpen(true)} />
      <Drawer placement="left" isOpen={open} onClose={close} size="xs">
        <DrawerOverlay />
        <DrawerContent aria-label="Main navigation" maxW="min(20rem, 90vw)">
          <DrawerCloseButton zIndex={101} />
          <Sidebar onNavigate={close} />
        </DrawerContent>
      </Drawer>
    </>
  );
}

const Layout = () => {
  const activity = usePageActivity();
  const notifications = useNotifications();
  const [desktop] = useMediaQuery(`(min-width: ${breakpoints.xl})`, { ssr: false });
  const [docked, setDocked] = useState(true);

  return (
    <Flex sx={layoutWrapper}>
      {desktop && <Sidebar isOpen={docked} />}
      <Flex sx={contentWrapper}>
        {desktop ? (
          <Navbar notifications={notifications} sidebarOpen={docked} onToggleSidebar={() => setDocked(open => !open)} />
        ) : (
          <CompactNavigation notifications={notifications} />
        )}

        <Box sx={pageWrapper}>
          <Box sx={pageBackground}>
            <Box sx={blobOne} />
            <Box sx={blobTwo} />
          </Box>

          <Box sx={pageContent}>
            <Outlet context={{ notifications, activity }} />
          </Box>
        </Box>
      </Flex>
    </Flex>
  );
};

export default Layout;
