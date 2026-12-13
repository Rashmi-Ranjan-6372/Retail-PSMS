import { colors, shadows } from "../../common/colors";

const modalContent = {
  // Keep the requested modal size as the upper limit on wider screens.
  "--modal-gutter": "clamp(8px, 2vmin, 24px)",
  w: "calc(100% - 2 * var(--modal-gutter))",
  maxH: "calc(100vh - 2 * var(--modal-gutter))",
  "@supports (height: 100dvh)": {
    maxH: "calc(100dvh - 2 * var(--modal-gutter))",
  },
  bg: colors.surface,
  borderRadius: "16px",
  boxShadow: shadows.modal,
  overflow: "hidden",
  // On very short screens allow the whole dialog to scroll.
  "@media (max-height: 320px)": { overflowY: "auto" },
};

export default modalContent;
