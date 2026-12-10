import { gradients } from "../../common/colors";

export const layoutWrapper = {
  display: "flex",
  width: "100%",
  maxW: "100vw",
  minW: 0,
  h: { base: "auto", md: "100vh" },
  minH: "100vh",
  overflow: "hidden",
  bg: gradients.dashboardGlass,
};

export const contentWrapper = {
  flex: 1,
  display: "flex",
  flexDirection: "column",
  minW: 0,
  minH: { md: 0 },
  m: 0,
  p: 0,
};

export const pageWrapper = {
  flex: 1,
  minW: 0,
  minH: 0,
  position: "relative",
  overflowY: "auto",
  overflowX: "hidden",
};

export const pageContent = {
  position: "relative",
  zIndex: 2,
  width: "100%",
  minW: 0,
  // Keep tablet spacing compact and add room as desktop content expands.
  p: { base: 4, md: 4, lg: 5, xl: 6 },
};

export default {
  layoutWrapper,
  contentWrapper,
  pageWrapper,
  pageContent,
};
