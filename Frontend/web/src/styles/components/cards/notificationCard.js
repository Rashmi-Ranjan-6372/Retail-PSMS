import { colors } from "../../common/colors";
import { tableActionButton } from "../buttons/iconButton";

export const notificationCard = {
  width: "100%",
  p: { base: 3, md: 4 },
  borderInlineStart: "4px solid transparent",
  "&[data-unread]": { borderInlineStartColor: colors.primary },
  "&[data-selected]": { borderColor: colors.primary, bg: colors.primaryBg },
  overflowWrap: "anywhere",
  fontSize: "sm",
};

export const notificationTimestamp = {
  fontSize: "xs",
  mt: 2,
  color: colors.textSecondary,
  "& svg": { display: "inline", verticalAlign: "middle", mr: 1 },
};

export const notificationActionButton = {
  ...tableActionButton,
  w: "32px",
  minW: "32px",
  h: "32px",
  fontSize: "16px",
  color: colors.textAccentStrong,
  "& svg": { stroke: "currentColor", strokeWidth: "0.45px" },
  _dark: { color: "teal.200" },
};

export const notificationDeleteButton = {
  ...notificationActionButton,
  color: colors.dangerDark,
  _dark: { color: "red.300" },
};
