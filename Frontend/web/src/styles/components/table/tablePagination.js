import { primaryButton, secondaryButton } from "../buttons";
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

export const paginationStyles = {
  footer: {
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    flexDirection: { base: "column", md: "row" },
    gap: 3,
    mt: 4,
    pt: 4,
    borderTop: "1px solid",
    borderColor: colors.borderLight,
    "@media print": { display: "none" },
  },
  summary: { fontSize: "sm", color: colors.textSecondary },
  controls: { alignItems: "center", justifyContent: "center", gap: 3, flexWrap: "wrap" },
  select: { w: "auto", size: "sm", h: "40px", borderRadius: "md" },
  navigation: tablePagination,
  previous: { ...secondaryButton, ...tablePaginationButton },
  next: { ...primaryButton, ...tablePaginationButton },
  page: tablePaginationText,
};

export default tablePagination;
