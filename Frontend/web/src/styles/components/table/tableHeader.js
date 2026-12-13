import { colors } from "../../common/colors";

const tableHeader = {
  bg: `linear-gradient(180deg, ${colors.glassStrong} 0%, ${colors.violetTint}65 100%)`,
  color: colors.textPrimary,
  fontWeight: "700",
  px: { base: 2, md: 3, "2xl": 4 },
  fontSize: { base: "12px", xl: "13px" },
  textTransform: "uppercase",
  letterSpacing: "0.4px",
  whiteSpace: "nowrap",
  _dark: {
    bg: "rgba(45,46,39,.94)",
    color: colors.textPrimary,
  },
};

export const sortableTableHeaderButton = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "flex-start",
  height: "auto",
  minW: 0,
  p: 0,
  textAlign: "left",
  textTransform: "inherit",
  fontSize: "inherit",
  fontWeight: "inherit",
  color: "inherit",
  _hover: { color: colors.textAccent },
};

export const sortableTableHeaderIcon = {
  ml: 2,
  boxSize: 3,
};

export const sortableTableHeaderIconActive = { color: colors.textAccent };
export const sortableTableHeaderIconInactive = { color: colors.textMuted };

export default tableHeader;
