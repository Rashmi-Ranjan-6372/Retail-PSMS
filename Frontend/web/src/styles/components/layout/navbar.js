import { colors, shadows, borders, gradients } from "../../common/colors";
import transitions from "../../common/transitions";
import { radius, zIndex } from "../../common/spacing";
import { slideUp } from "../../common/animations";
import { layoutScale } from "./layout";

export const navbarWrapper = {
  position: "sticky",
  top: 0,
  zIndex: zIndex.sticky,

  width: "100%",
  maxWidth: "100%",
  minWidth: 0,

  mx: 0,
  my: 0,

  h: "65px",
  minH: "65px",

  px: { base: "10px", md: "14px", xl: "16px" },
  py: 0,

  display: "flex",
  flexDirection: "row",
  justifyContent: "space-between",
  alignItems: "center",

  gap: { base: 1, sm: 2, md: 3, xl: 4 },
  "@media (max-width: 359px)": {
    px: 1,
    "& button[aria-label]": { minW: "32px", maxW: "34px", px: 0 },
  },
  flexShrink: 0,
  alignSelf: "stretch",
  boxSizing: "border-box",

  bg: gradients.glass,
  _dark: { bg: colors.glassHeader, boxShadow: shadows.card },
  backdropFilter: "blur(28px) saturate(155%)",
  WebkitBackdropFilter: "blur(28px) saturate(155%)",

  borderBottom: borders.glass,
  boxShadow: "0 10px 30px rgba(167,139,250,.07), 0 4px 18px rgba(244,114,182,.06), inset 0 -1px 0 rgba(255,255,255,.8)",

  borderRadius: 0,
};

export const searchWrapper = {
  "@media (max-width: 479px)": {
    "&:not(:focus-within) input": { px: 0, color: "transparent" },
    "&:not(:focus-within) input::placeholder": { color: "transparent" },
    "&:focus-within": {
      position: "absolute", left: 2, right: 2, width: "auto",
      zIndex: 2, bg: colors.surface, borderRadius: radius.glass,
    },
  },
  width: "100%",
  maxWidth: { base: "100%", md: "360px", xl: "470px" },
  minWidth: 0,
  flex: "1 1 auto",
  m: 0,
  p: 0,
};

export const rightSection = {
  flexShrink: 0,
  alignItems: "center",
  ml: "auto",
  m: 0,
};

export const dateTimePill = {
  px: 3,
  py: 2,
  border: `1px solid ${colors.glassBorderStrong}`,
  borderRadius: "14px",
  bg: colors.glassStrong,
  _dark: { boxShadow: shadows.card },
  boxShadow: "0 8px 22px rgba(124,58,237,.07), inset 0 1px 0 rgba(255,255,255,.96)",
  backdropFilter: "blur(16px) saturate(145%)",
  WebkitBackdropFilter: "blur(16px) saturate(145%)",
  flexShrink: 0,
};

export const platformPill = {
  px: 3,
  py: 2,
  borderRadius: "12px",
  bg: "rgba(204,251,241,.62)",
  color: colors.textAccentStrong,
  border: `1px solid ${colors.glassBorderStrong}`,
  boxShadow: "0 6px 18px rgba(20,184,166,.08), inset 0 1px 0 rgba(255,255,255,.95)",
  whiteSpace: "nowrap",
  _dark: {
    bg: "rgba(20,184,166,.16)",
    borderColor: colors.glassBorderStrong,
    color: colors.primaryLight,
  },
};

export const notificationWrapper = {
  position: "relative",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
};

export const userButton = {
  cursor: "pointer",

  px: "12px",
  py: "8px",

  borderRadius: "12px",

  color: colors.textPrimary,
  transition: transitions.normal,
  whiteSpace: "nowrap",

  _hover: {
    bg: colors.glassHover,
    color: colors.textAccent,
    boxShadow: shadows.card,
  },
};

export const userInfo = {
  display: { base: "none", xl: "flex" },
  maxW: { xl: "9rem", "2xl": "12rem" },
  "& > p": { maxW: "100%", overflow: "hidden", textOverflow: "ellipsis" },
  flexDirection: "column",
  alignItems: "flex-start",
  lineHeight: 1.2,
};

export const userName = {
  fontSize: "14px",
  fontWeight: "600",
  color: colors.textPrimary,
};

export const userRole = {
  fontSize: "12px",
  color: colors.textMuted,
};

export const menuList = {
  minW: "min(240px, 90vw)",
  maxW: "min(22rem, 94vw)",
  maxH: "calc(100dvh - 5rem)",

  bg: gradients.glass,

  backdropFilter: "blur(22px) saturate(150%)",
  WebkitBackdropFilter: "blur(22px) saturate(150%)",

  border: borders.glassStrong,
  borderRadius: radius.glass,

  boxShadow: shadows.dropdown,

  py: "8px",
  overflowY: "auto",
  overflowX: "hidden",
  animation: `${slideUp} 180ms ease-out both`,
};

// Keep Popper coordinates in viewport pixels and scale only the menu contents.
export const navbarDropdown = {
  ...menuList,
  ...layoutScale,
  minW: 0,
  w: "min(calc(264px * var(--layout-scale, 1)), calc(100vw - 24px))",
  maxH: "calc(100dvh - 92px)",
  overscrollBehavior: "contain",
  overflowWrap: "anywhere",
  fontSize: "sm",
  py: 1,
  "& > *": { zoom: "var(--layout-scale, 1)" },
};

export const menuItem = {
  fontSize: "14px",

  color: colors.textPrimary,

  py: "10px",
  px: "16px",

  transition: transitions.normal,
  borderRadius: "10px",

  _hover: {
    bg: colors.glassHover,
    color: colors.textAccent,
  },

  _focus: {
    bg: colors.glassHover,
    color: colors.textAccent,
  },

  _active: {
    bg: colors.glassActive,
    color: colors.textAccentStrong,
  },
};

export const logoutItem = {
  ...menuItem,

  color: colors.textDanger,

  _hover: {
    bg: colors.dangerBg,
    color: colors.dangerDark,
  },
};

export const divider = {
  borderColor: colors.glassBorder,
};

export const profileCard = {
  overflowWrap: "anywhere",
  px: 4,
  py: 2,
  textAlign: "center",
  bg: colors.glassHeader,
};

export const logoWrapper = {
  display: "flex",
  alignItems: "center",
  gap: "12px",
};

export const logoImage = {
  h: "42px",
  objectFit: "contain",
};

export const title = {
  fontSize: "18px",
  fontWeight: "700",
  color: colors.textPrimary,
};

export default {
  navbarWrapper,
  searchWrapper,
  rightSection,
  dateTimePill,
  platformPill,
  notificationWrapper,
  userButton,
  userInfo,
  userName,
  userRole,
  menuList,
  navbarDropdown,
  menuItem,
  logoutItem,
  divider,
  profileCard,
  logoWrapper,
  logoImage,
  title,
};
