import { colors, shadows } from "../../common/colors";
import { radius } from "../../common/spacing";

const searchFilter = {
  width: "100%",
  height: "42px",
  pt: 0,
  pb: 0,
  pl: "42px",
  pr: "14px",
  borderRadius: radius.glass,
  border: `1px solid ${colors.border}`,
  background: colors.glassStrong,
  color: colors.textPrimary,
  backdropFilter: "blur(12px)",
  fontSize: "14px",
  _placeholder: {
    color: colors.textMuted,
  },
  _hover: {
    borderColor: colors.primaryLight,
  },
  _focus: {
    borderColor: colors.primary,
    boxShadow: shadows.inputFocus,
  },
};

export default searchFilter;
