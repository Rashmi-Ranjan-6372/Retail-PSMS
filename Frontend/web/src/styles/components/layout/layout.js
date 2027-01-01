import { colors, gradients } from "../../common/colors";
import { breakpoints } from "../../common/spacing";

export const layoutScale = {
  // Keep the desktop grid usable while scaling both pixel and rem dimensions.
  [`@media screen and (min-width: ${breakpoints.xl}) and (width < ${breakpoints["2xl"]})`]: {
    "--layout-scale": "0.8",
    "@media (min-width: 80em)": { "--layout-scale": "0.9" },
    "@supports (zoom: calc(100vw / 1px))": {
      "--layout-scale": "clamp(0.8, 100vw / 1536px, 1)",
    },
  },
};

export const layoutWrapper = {
  display: "flex",
  width: "100%",
  ...layoutScale,
  zoom: "var(--layout-scale, 1)",
  minW: 0,
  h: "calc(100vh / var(--layout-scale, 1))",
  "@supports (height: 100dvh)": { height: "calc(100dvh / var(--layout-scale, 1))" },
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
  _dark: { backgroundImage: "none" },
  backgroundImage: `radial-gradient(circle 420px at 70px 70px, ${colors.roseGlow}, transparent),
    radial-gradient(circle 380px at right 30px bottom 30px, ${colors.mintGlow}, transparent)`,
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
