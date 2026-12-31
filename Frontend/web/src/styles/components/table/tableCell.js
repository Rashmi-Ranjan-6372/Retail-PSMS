import { colors } from "../../common/colors";

const tableCell = {
  px: { base: 2, md: 3, "2xl": 4 },
  py: { base: 3, xl: "14px" },
  "&:first-of-type": { fontWeight: "semibold", color: colors.textPrimary },
  verticalAlign: "middle",
  lineHeight: "1.45",
  fontVariantNumeric: "tabular-nums",
  "& .chakra-badge": { borderRadius: "full", px: 2, py: 1, fontSize: "xs", fontWeight: "semibold", textTransform: "none" },
  overflowWrap: "break-word",
  borderBottom: `1px solid ${colors.borderLight}`,
  color: colors.textSecondary,
  fontSize: { base: "13px", xl: "14px" },
};

export default tableCell;