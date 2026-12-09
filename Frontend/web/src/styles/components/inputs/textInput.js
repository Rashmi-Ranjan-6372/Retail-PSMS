import { colors, shadows } from "../../common/colors";
import { radius } from "../../common/spacing";
const textInput = {
  width: "100%",
  h: "55px",
  px: "15px",
  pt: "20px",
  pb: "0",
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

export default textInput;
