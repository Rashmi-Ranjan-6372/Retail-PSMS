import { gradients } from "../../common/colors";

export const layoutWrapper = {
  display: "flex",
  width: "100%",
  maxW: "100vw",
  minW: 0,
  h: "100vh",
  "@supports (height: 100dvh)": { height: "100dvh" },
  minH: 0,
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
  p: { base: 3, md: 4, lg: 5, "2xl": 6 },
  pb: "max(1.5rem, env(safe-area-inset-bottom))",
};

export default {
  layoutWrapper,
  contentWrapper,
  pageWrapper,
  pageContent,
};
