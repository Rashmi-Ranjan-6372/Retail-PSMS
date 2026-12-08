import { colors, shadows, borders } from "../../common/colors";
import transitions from "../../common/transitions";

export const navbarWrapper = {
  position: "sticky",
  top: 0,
  zIndex: 1000,

  width: "100%",
  maxWidth: "100%",
  minWidth: 0,

  mx: 0,
  my: 0,

  h: "65px",
  minH: "65px",

  px: "16px",
  py: 0,

  display: "flex",
  flexDirection: "row",
  justifyContent: "space-between",
  alignItems: "center",

  gap: 4,
  flexShrink: 0,
  boxSizing: "border-box",

  bg: colors.glassStrong,
  backdropFilter: "blur(22px)",
  WebkitBackdropFilter: "blur(22px)",

  borderBottom: borders.glass,
  boxShadow: shadows.sidebar,

  borderRadius: 0,
};

export const searchWrapper = {
  width: "100%",
  maxWidth: "520px",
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

export const branchWrapper = {
  minW: "220px",
  flexShrink: 0,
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
    color: colors.primary,
    boxShadow: shadows.card,
  },
};

export const userInfo = {
  display: "flex",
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
  minW: "240px",

  bg: colors.glassStrong,

  backdropFilter: "blur(22px)",
  WebkitBackdropFilter: "blur(22px)",

  border: borders.glass,
  borderRadius: "14px",

  boxShadow: shadows.dropdown,

  py: "8px",
  overflow: "hidden",
};

export const menuItem = {
  fontSize: "14px",

  color: colors.textPrimary,

  py: "10px",
  px: "16px",

  transition: transitions.normal,

  _hover: {
    bg: colors.glassHover,
    color: colors.primary,
  },

  _focus: {
    bg: colors.glassHover,
    color: colors.primary,
  },
};

export const logoutItem = {
  ...menuItem,

  color: colors.danger,

  _hover: {
    bg: colors.dangerBg,
    color: colors.dangerDark,
  },
};

export const divider = {
  borderColor: colors.glassBorder,
};

export const profileCard = {
  px: 4,
  py: 4,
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
  branchWrapper,
  notificationWrapper,
  userButton,
  userInfo,
  userName,
  userRole,
  menuList,
  menuItem,
  logoutItem,
  divider,
  profileCard,
  logoWrapper,
  logoImage,
  title,
};
