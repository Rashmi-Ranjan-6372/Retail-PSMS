import { colors, shadows, gradients } from "../../common/colors";
import { buttonBase } from "./buttonBase";

export const primaryButton = {
  ...buttonBase,
  width: "100%",
  h: "50px",
  bg: gradients.primary,
  color: colors.white,
  boxShadow: shadows.primary,

  _hover: {
    bg: `linear-gradient(135deg, ${colors.primaryDark} 0%, ${colors.primary} 60%, ${colors.primaryLight} 100%)`,
    transform: "translateY(-2px)",
    boxShadow: shadows.primaryHover,
  },

  _active: {
    transform: "scale(.98)",
  },
};

export const accentButton = {
  ...buttonBase,
  width: "auto",
  minW: "max-content",
  h: "40px",
  px: "18px",
  bg: gradients.action,
  color: colors.white,
  border: `1px solid ${colors.glassBorderStrong}`,
  boxShadow: shadows.primary,
  fontSize: "13px",
  whiteSpace: "nowrap",

  _hover: {
    bg: gradients.action,
    transform: "translateY(-2px)",
    boxShadow: shadows.primaryHover,
  },
};

export const successButton = {
  ...buttonBase,
  width: "100%",
  h: "50px",
  bg: `linear-gradient(135deg, ${colors.successDark}, ${colors.success}, ${colors.successLight})`,
  color: colors.white,
  border: `1px solid ${colors.glassBorderStrong}`,
  boxShadow: `0 8px 20px rgba(22,163,74,.22), inset 0 1px 0 rgba(255,255,255,.34)`,

  _hover: {
    filter: "brightness(1.04)",
    boxShadow: `0 12px 26px rgba(22,163,74,.28), inset 0 1px 0 rgba(255,255,255,.38)`,
  },
};

export const warningButton = {
  ...buttonBase,
  width: "100%",
  h: "50px",
  bg: `linear-gradient(135deg, ${colors.warningDark}, ${colors.warning}, ${colors.warningLight})`,
  color: colors.white,
  border: `1px solid ${colors.glassBorderStrong}`,
  boxShadow: `0 8px 20px rgba(217,119,6,.22), inset 0 1px 0 rgba(255,255,255,.34)`,

  _hover: {
    filter: "brightness(1.04)",
    boxShadow: `0 12px 26px rgba(217,119,6,.28), inset 0 1px 0 rgba(255,255,255,.38)`,
  },
};

export const dangerButton = {
  ...buttonBase,
  width: "100%",
  h: "50px",
  bg: `linear-gradient(135deg, ${colors.dangerDark}, ${colors.danger}, ${colors.dangerLight})`,
  color: colors.white,
  border: `1px solid ${colors.glassBorderStrong}`,
  boxShadow: `0 8px 20px rgba(220,38,38,.22), inset 0 1px 0 rgba(255,255,255,.34)`,

  _hover: {
    filter: "brightness(1.04)",
    boxShadow: `0 12px 26px rgba(220,38,38,.28), inset 0 1px 0 rgba(255,255,255,.38)`,
  },
};

export default {
  primaryButton,
  accentButton,
  successButton,
  warningButton,
  dangerButton,
};
