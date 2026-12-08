
import { colors, shadows, borders } from "../../common/colors";
import transitions from "../../common/transitions";
import { logoFloat } from "../../common/animations";

export const sidebarContainer = {
  display: "flex",
  flexDirection: "column",

  width: "290px",
  minWidth: "290px",
  maxWidth: "290px",

  height: "100vh",
  minHeight: "100vh",
  maxHeight: "100vh",

  flexShrink: 0,

  bg: colors.glassStrong,

  backdropFilter: "blur(22px)",
  WebkitBackdropFilter: "blur(22px)",

  borderRight: borders.glass,
  boxShadow: shadows.sidebar,

  boxSizing: "border-box",
};

export const sidebarWrapper = {
  ...sidebarContainer,

  position: "sticky",
  top: 0,
  zIndex: 100,

  overflow: "hidden",
};

export const sidebarHeader = {
  display: "flex",
  justifyContent: "center",
  alignItems: "center",

  minH: "110px",
  height: "110px",
  flexShrink: 0,

  bg: colors.glassHeader,

  borderBottom: borders.glass,
};

export const sidebarLogoWrapper = {
  width: "76px",
  height: "76px",

  borderRadius: "20px",

  bg: colors.white,
  border: borders.glassStrong,

  display: "flex",
  justifyContent: "center",
  alignItems: "center",

  overflow: "hidden",

  boxShadow: shadows.card,
  transition: transitions.normal,

  animation: `${logoFloat} 4s ease-in-out infinite`,

  _hover: {
    transform: "translateY(-3px)",
    boxShadow: shadows.primary,
  },
};

export const sidebarLogoImage = {
  width: "54px",
  height: "54px",
  objectFit: "contain",
};

export const sidebarMenuWrapper = {
  flex: 1,
  minHeight: 0,
  height: "100%",

  overflowY: "auto",
  overflowX: "hidden",

  py: 5,
  px: 3,

  overscrollBehaviorY: "contain",
  WebkitOverflowScrolling: "touch",

  // Firefox scrollbar
  scrollbarWidth: "thin",
  scrollbarColor: `${colors.gray300} transparent`,

  // Chrome, Edge and Safari scrollbar
  "&::-webkit-scrollbar": {
    width: "5px",
  },

  "&::-webkit-scrollbar-track": {
    background: "transparent",
    margin: "6px 0",
  },

  "&::-webkit-scrollbar-thumb": {
    background: colors.gray300,
    borderRadius: "20px",
    transition: transitions.normal,
  },

  "&::-webkit-scrollbar-thumb:hover": {
    background: colors.primaryLight,
  },

  "&::-webkit-scrollbar-corner": {
    background: "transparent",
  },
};

export const sidebarMenu = {
  display: "flex",
  flexDirection: "column",
  gap: "3px",
  width: "100%",
};

export const sidebarItem = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",

  width: "100%",
  minHeight: "48px",
  height: "48px",

  pl: "16px",
  pr: "16px",

  borderRadius: "10px",

  cursor: "pointer",
  userSelect: "none",

  position: "relative",

  color: colors.textPrimary,
  transition: transitions.normal,

  _hover: {
    bg: colors.glassHover,
    color: colors.primary,
    transform: "translateX(3px)",
  },
};

export const sidebarItemContent = {
  display: "flex",
  alignItems: "center",
  gap: "13px",

  flex: 1,
  minWidth: 0,
};

export const sidebarItemText = {
  fontSize: "13.5px",
  fontWeight: "600",

  color: "inherit",

  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
};

export const sidebarIcon = {
  boxSize: 5,
  fontSize: "18px",

  color: "inherit",

  flexShrink: 0,
  transition: transitions.normal,
};

export const sidebarHover = {
  bg: colors.glassHover,
  color: colors.primary,
};

export const sidebarActive = {
  bg: colors.primary,
  color: colors.white,

  borderRadius: "10px",

  marginX: "0px",

  boxShadow: shadows.primary,

  transform: "translateX(2px)",

  transition: transitions.menu,

  zIndex: 2,

  _hover: {
    bg: colors.primaryDark,
    color: colors.white,
    transform: "translateX(2px)",
    boxShadow: shadows.primaryHover,
  },
};

export const sidebarInactive = {
  bg: "transparent",
  color: colors.textPrimary,

  _hover: {
    bg: colors.glassHover,
    color: colors.primary,
  },
};


export const sidebarSubMenu = {
  mt: "2px",
  ml: "14px",
  pl: "10px",

  borderLeft: `2px solid ${colors.primaryTransparent}`,
};


export const sidebarChevron = {
  fontSize: "12px",
  color: colors.textMuted,

  flexShrink: 0,
  transition: transitions.normal,
};

export default {
  sidebarContainer,
  sidebarWrapper,
  sidebarHeader,
  sidebarLogoWrapper,
  sidebarLogoImage,
  sidebarMenuWrapper,
  sidebarMenu,
  sidebarItem,
  sidebarItemContent,
  sidebarItemText,
  sidebarIcon,
  sidebarHover,
  sidebarActive,
  sidebarInactive,
  sidebarSubMenu,
  sidebarChevron,
};
