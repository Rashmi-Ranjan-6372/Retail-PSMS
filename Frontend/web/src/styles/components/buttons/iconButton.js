import { colors, shadows, gradients } from "../../common/colors";
import { buttonBase } from "./buttonBase";

export const iconButton = {
  ...buttonBase,
  w: "42px",
  h: "42px",
  minW: "42px",
  p: 0,
  bg: gradients.glass,
  color: colors.textAccent,
  border: `1px solid ${colors.glassBorderStrong}`,
  boxShadow: shadows.glassSoft,
  backdropFilter: "blur(12px)",
  WebkitBackdropFilter: "blur(12px)",

  _hover: {
    bg: colors.glassStrong,
    borderColor: colors.glassBorderStrong,
    boxShadow: shadows.glass,
    transform: "translateY(-1px)",
  },
};

export const tableActionButton = {
  ...buttonBase,
  w: "34px",
  h: "34px",
  minW: "34px",
  p: 0,
  bg: colors.glassLight,
  color: colors.textAccent,
  border: `1px solid ${colors.glassBorderStrong}`,
  boxShadow: shadows.glassSoft,

  _hover: {
    bg: colors.glassStrong,
    borderColor: colors.glassBorderStrong,
    boxShadow: shadows.glass,
  },
};

export default {
  iconButton,
  tableActionButton,
};
