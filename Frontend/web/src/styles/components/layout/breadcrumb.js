import { colors } from "../../common/colors";

export const breadcrumb = {
  spacing: "8px",
  separator: colors.textMuted,
};

export const breadcrumbHome = {
  color: colors.textAccent,
  fontWeight: 600,
};

export const breadcrumbLink = {
  color: colors.textSecondary,
  _hover: { color: colors.textAccent, textDecoration: "underline" },
};

export const breadcrumbCurrent = {
  color: colors.textPrimary,
  fontWeight: 600,
};

export default { breadcrumb, breadcrumbHome, breadcrumbLink, breadcrumbCurrent };
