import { colors } from "../../common/colors";
import { spacing } from "../../common/spacing";

const tablePagination = {
  display: "flex",
  flexDirection: "row",
  justifyContent: "center",
  alignItems: "center",
  flexWrap: "wrap",
  gap: spacing.sm,
  width: "auto",
  maxW: "100%",
};

export const tablePaginationButton = {
  width: "auto",
  minW: { base: "72px", md: "96px" },
  h: "40px",
  px: spacing.md,
  flexShrink: 0,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  whiteSpace: "nowrap",
};

export const tablePaginationText = {
  minW: { base: "72px", md: "96px" },
  h: "40px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  px: spacing.xs,
  color: colors.textSecondary,
  fontSize: "14px",
  fontWeight: "600",
  whiteSpace: "nowrap",
};

export default tablePagination;
