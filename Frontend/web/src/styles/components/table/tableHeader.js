import { colors } from "../../common/colors";

const tableHeader = {
  bg: `linear-gradient(180deg, ${colors.glassStrong} 0%, ${colors.violetTint}65 100%)`,
  color: colors.textPrimary,
  fontWeight: "700",
  fontSize: "13px",
  textTransform: "uppercase",
  letterSpacing: "0.4px",
  whiteSpace: "nowrap",
  _dark: {
    bg: "rgba(45,46,39,.94)",
    color: colors.textPrimary,
  },
};

export default tableHeader;
