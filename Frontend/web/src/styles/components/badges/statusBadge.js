import { colors } from "../../common/colors";
import { badge } from "./badges";

export const successBadge = {
  ...badge,
  bg: colors.successBg,
  color: colors.textSuccess,
};

export const dangerBadge = {
  ...badge,
  bg: colors.dangerBg,
  color: colors.textDanger,
};

export const warningBadge = {
  ...badge,
  bg: colors.warningBg,
  color: colors.textWarning,
};

export const infoBadge = {
  ...badge,
  bg: colors.infoBg,
  color: colors.textInfo,
};

export const activeBadge = {
  ...successBadge,
};

export const inactiveBadge = {
  ...badge,
  bg: colors.warningBg,
  color: colors.textWarningDark,
  border: `1px solid ${colors.warning}35`,
  fontWeight: "700",
};

export default {
  successBadge,
  dangerBadge,
  warningBadge,
  infoBadge,
  activeBadge,
  inactiveBadge,
};

export const expiryBadge = {
  rounded: "full", px: 2, py: 1, textTransform: "none",
};
