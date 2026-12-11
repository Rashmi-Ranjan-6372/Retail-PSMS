import { useEffect, useState } from "react";
import { Flex, Box } from "@chakra-ui/react";
import { Outlet } from "react-router-dom";

import Navbar from "./Navbar";
import Sidebar from "./Sidebar";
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


const Layout = () => {
  const notifications = useNotifications();
  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    window.matchMedia("(min-width: 62em)").matches,
  );

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 62em)");
    const syncSidebarToViewport = (event) => setIsSidebarOpen(event.matches);

    desktopQuery.addEventListener("change", syncSidebarToViewport);
    return () => desktopQuery.removeEventListener("change", syncSidebarToViewport);
  }, []);

  return (
    <Flex sx={layoutWrapper}>
      <Sidebar isOpen={isSidebarOpen} />

      <Flex sx={contentWrapper}>
        <Navbar notifications={notifications} onToggleSidebar={() => setIsSidebarOpen((isOpen) => !isOpen)} />

        <Box sx={pageWrapper}>
          <Box sx={pageBackground}>
            <Box sx={blobOne} />
            <Box sx={blobTwo} />
          </Box>

          <Box sx={pageContent}>
            <Outlet context={{ notifications }} />
          </Box>
        </Box>
      </Flex>
    </Flex>
  );
};

export default Layout;
