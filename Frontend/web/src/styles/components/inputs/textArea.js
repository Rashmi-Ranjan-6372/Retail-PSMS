import { colors, shadows } from "../../common/colors";
import { radius } from "../../common/spacing";
const textArea = {
  minH: "96px",
  pt: "24px",
  bg: colors.surface,
  color: colors.textPrimary,
  border: `1.5px solid ${colors.border}`,
  borderRadius: radius.glass,
  fontSize: "15px",
  transition: ".25s",

  _hover: {
    borderColor: colors.primaryLight,
  },

  _focusVisible: {
    borderColor: colors.primary,
    boxShadow: shadows.inputFocus,
  },
};

export default textArea;
