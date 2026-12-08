import { Flex, Box } from "@chakra-ui/react";
import { Outlet } from "react-router-dom";

import Navbar from "./Navbar";
import Sidebar from "./Sidebar";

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

import sidebar from "../../../styles/components/layout/sidebar";

const Layout = () => {
  return (
    <Flex sx={layoutWrapper}>
      <Box sx={sidebar.sidebarWrapper}>
        <Sidebar />
      </Box>

      <Flex sx={contentWrapper}>
        <Navbar />

        <Box sx={pageWrapper}>
          <Box sx={pageBackground}>
            <Box sx={blobOne} />
            <Box sx={blobTwo} />
          </Box>

          <Box sx={pageContent}>
            <Outlet />
          </Box>
        </Box>
      </Flex>
    </Flex>
  );
};

export default Layout;
