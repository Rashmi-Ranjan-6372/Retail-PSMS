import { colors, shadows } from "../../common/colors";
import { cardBase } from "./cardBase";

export const glassCard = {
  ...cardBase,
  position: "relative",
  zIndex: 2,
  width: "100%",
  maxW: "480px",
  p: {
    base: "28px",
    md: "40px",
  },
  bg: colors.glassStrong,
  backdropFilter: "blur(24px)",
  WebkitBackdropFilter: "blur(24px)",
  border: `1px solid ${colors.glassBorderStrong}`,
  borderRadius: "24px",
  boxShadow: shadows.glassStrong,
  transition: "all .3s ease",
  _hover: {
    transform: "translateY(-4px)",
    boxShadow: shadows.glassStrong,
  },
};

export const modalCard = {
  ...cardBase,
  p: "30px",
  borderRadius: "16px",
  boxShadow: shadows.modal,
};

export const loginCard = {
  ...glassCard,
};

export default {
  glassCard,
  modalCard,
  loginCard,
};
