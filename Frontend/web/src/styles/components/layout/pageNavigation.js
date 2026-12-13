import { colors } from "../../common/colors";

export const pageNavigation = {
  alignItems: "center",
  justifyContent: "space-between",
  gap: 3,
  mb: 3,
  flexWrap: "wrap",
};

export const pageNavigationButton = {
  h: 8,
  px: 3,
  fontSize: "sm",
  color: colors.textSecondary,
  _hover: {
    color: colors.textAccent,
    bg: colors.mintTint,
  },
};

export default { pageNavigation, pageNavigationButton };
