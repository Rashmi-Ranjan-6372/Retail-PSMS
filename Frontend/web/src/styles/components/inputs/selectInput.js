import { colors, shadows, gradients } from "../../common/colors";
import { radius } from "../../common/spacing";

const selectInput = {
  h: "55px",
  pt: "0",
  bg: gradients.glass,
  color: colors.textPrimary,
  border: `1px solid ${colors.glassBorderStrong}`,
  borderRadius: radius.glass,
  fontSize: "15px",
  boxShadow: shadows.glassSoft,
  backdropFilter: "blur(14px) saturate(140%)",
  WebkitBackdropFilter: "blur(14px) saturate(140%)",
  transition: "all .2s ease",
  iconColor: colors.primary,

  "& option": {
    backgroundColor: colors.surface,
    color: colors.textPrimary,
    fontFamily: "inherit",
    padding: "10px 12px",
  },

  "& option:checked": {
    backgroundColor: colors.primary,
    color: colors.white,
  },

  "& option:hover, & option:focus": {
    backgroundColor: colors.primaryBg,
    color: colors.textAccentStrong,
  },

  _hover: {
    borderColor: colors.glassBorderStrong,
    boxShadow: shadows.glass,
  },

  _focusVisible: {
    borderColor: colors.primary,
    boxShadow: shadows.inputFocus,
    bg: colors.glassStrong,
  },

  _dark: {
    "& option": {
      backgroundColor: colors.surface,
      color: colors.textPrimary,
    },
  },
};

export default selectInput;
