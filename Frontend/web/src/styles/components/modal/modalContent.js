import { colors, shadows } from "../../common/colors";
import { layoutScale } from "../layout/layout";

const modalContent = {
  // Keep the requested modal size as the upper limit on wider screens.
  ...layoutScale,
  zoom: "var(--layout-scale, 1)",
  "--modal-gutter": "clamp(8px, 2vmin, 20px)",
  my: 0,
  minW: 0,
  w: "calc(100% - 2 * var(--modal-gutter))",
  maxH: "calc(100vh - 2 * var(--modal-gutter))",
  "@supports (height: 100dvh)": {
    maxH: "calc((min(100dvh, var(--dialog-height, 100dvh)) - 2 * var(--modal-gutter)) / var(--layout-scale, 1))",
  },
  bg: colors.surface,
  borderRadius: { base: "12px", md: "16px" },
  fontSize: { base: "13px", md: "14px" },
  boxShadow: shadows.modal,
  overflowX: "hidden",
  overflowY: "auto",
  overscrollBehavior: "contain",
};

export default modalContent;
