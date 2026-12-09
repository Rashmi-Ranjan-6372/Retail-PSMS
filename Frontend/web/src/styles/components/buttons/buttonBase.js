import transitions from "../../common/transitions";
import { colors, shadows, gradients } from "../../common/colors";
import { radius } from "../../common/spacing";

export const buttonBase = {
  borderRadius: radius.glass,
  fontWeight: "600",
  fontSize: "15px",
  color: colors.textPrimary,
  bg: gradients.glass,
  border: `1px solid ${colors.glassBorderStrong}`,
  boxShadow: shadows.glassSoft,
  backdropFilter: "blur(12px)",
  WebkitBackdropFilter: "blur(12px)",
  transition: transitions.normal,
  cursor: "pointer",

  _hover: {
    bg: colors.glassStrong,
    borderColor: colors.glassBorderStrong,
    boxShadow: shadows.glass,
    transform: "translateY(-1px)",
  },

  _active: {
    transform: "translateY(0) scale(.98)",
    boxShadow: shadows.glassSoft,
  },

  _focusVisible: {
    outline: "none",
    boxShadow: `${shadows.inputFocus}, ${shadows.glassSoft}`,
  },

  _disabled: {
    opacity: 0.6,
    cursor: "not-allowed",
    transform: "none",
  },
};

export default {
  buttonBase,
};
