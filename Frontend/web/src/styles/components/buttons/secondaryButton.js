import { colors, shadows, gradients } from "../../common/colors";
import { buttonBase } from "./buttonBase";

export const secondaryButton = {
  ...buttonBase,
  width: "100%",
  h: "50px",
  bg: gradients.glass,
  color: colors.textAccent,
  border: `1px solid ${colors.glassBorderStrong}`,
  boxShadow: shadows.glassSoft,

  _hover: {
    bg: gradients.glass,
    boxShadow: shadows.glass,
  },
};

export const outlineButton = {
  ...buttonBase,
  width: "100%",
  h: "50px",
  bg: colors.glassLight,
  color: colors.textAccent,
  border: `1px solid ${colors.primary}`,

  _hover: {
    bg: colors.glassStrong,
    boxShadow: shadows.glass,
  },
};

export const ghostButton = {
  ...buttonBase,
  bg: colors.transparent,
  color: colors.textAccent,

  _hover: {
    bg: colors.glassHover,
    boxShadow: shadows.glassSoft,
  },
};

export const ghostFullButton = {
  ...ghostButton,
  width: "100%",
  h: "48px",
  mt: "16px",
};

export default {
  secondaryButton,
  outlineButton,
  ghostButton,
  ghostFullButton,
};
