import { colors, shadows } from "../../common/colors";
import { radius } from "../../common/spacing";

const pinInput = {
  w: "55px",
  h: "60px",
  textAlign: "center",
  fontSize: "26px",
  fontWeight: "700",
  bg: colors.surface,
  border: `1.5px solid ${colors.border}`,
  borderRadius: radius.glass,
  transition: ".25s",

  _hover: {
    borderColor: colors.primaryLight,
  },

  _focusVisible: {
    borderColor: colors.primary,
    boxShadow: shadows.inputFocus,
    transform: "scale(1.08)",
  },
};

export default pinInput;
