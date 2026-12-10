
import { colors, shadows, borders, gradients } from "../../common/colors";
import transitions from "../../common/transitions";
import { logoFloat } from "../../common/animations";

export const sidebarContainer = {
  display: "flex",
  flexDirection: "column",

  width: { base: "64px", md: "64px", lg: "210px", xl: "260px" },
  minWidth: { base: "64px", md: "64px", lg: "210px", xl: "260px" },
  maxWidth: { base: "64px", md: "64px", lg: "210px", xl: "260px" },

  height: "100vh",
  minHeight: "100vh",
  maxHeight: "100vh",

  flexShrink: 0,

  bg: gradients.glass,

  backdropFilter: "blur(28px) saturate(155%)",
  WebkitBackdropFilter: "blur(28px) saturate(155%)",

  borderRight: borders.glass,
  boxShadow: "10px 0 38px rgba(167,139,250,.09), 2px 0 22px rgba(244,114,182,.08), inset -1px 0 0 rgba(255,255,255,.78)",

  boxSizing: "border-box",
};

export const sidebarWrapper = {
  ...sidebarContainer,

  position: "sticky",
  top: 0,
  zIndex: 100,

  overflow: "hidden",
  opacity: 1,
  visibility: "visible",
  pointerEvents: "auto",
  transition:
    "width .25s ease, min-width .25s ease, max-width .25s ease, opacity .2s ease, visibility 0s linear",
};

export const sidebarCollapsed = {
  ...sidebarWrapper,
  width: 0,
  minWidth: 0,
  maxWidth: 0,
  borderRight: "none",
  boxShadow: "none",
  visibility: "hidden",
  opacity: 0,
  pointerEvents: "none",
  transition:
    "width .25s ease, min-width .25s ease, max-width .25s ease, opacity .2s ease, visibility 0s linear .25s",
};

export const sidebarHeader = {
  display: "flex",
  justifyContent: "center",
  alignItems: "center",

  minH: { base: "64px", md: "72px", lg: "82px", xl: "90px" },
  height: { base: "64px", md: "72px", lg: "82px", xl: "90px" },
  flexShrink: 0,

  bg: colors.glassHeader,

  borderBottom: borders.glass,
};

export const sidebarLogoWrapper = {
  width: { base: "38px", md: "46px", lg: "58px", xl: "64px" },
  height: { base: "38px", md: "46px", lg: "58px", xl: "64px" },

  borderRadius: "20px",

  bg: colors.surface,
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
  width: { base: "30px", md: "36px", lg: "44px", xl: "50px" },
  height: { base: "30px", md: "36px", lg: "44px", xl: "50px" },
  objectFit: "contain",
};

export const sidebarMenuWrapper = {
  flex: 1,
  minHeight: 0,
  height: "100%",

  overflowY: "auto",
  overflowX: "hidden",

  py: { base: 3, xl: 5 },
  px: { base: 1, md: 2, xl: 3 },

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
  minHeight: "46px",
  height: "46px",

  pl: { base: "8px", md: "12px", xl: "16px" },
  pr: { base: "8px", md: "12px", xl: "16px" },

  borderRadius: "14px",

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
  justifyContent: { base: "center", lg: "flex-start" },

  flex: 1,
  minWidth: 0,
};

export const sidebarItemText = {
  fontSize: "13.5px",
  fontWeight: "600",

  color: "inherit",
  display: { base: "none", lg: "block" },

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
  bg: gradients.sidebarActive,
  color: colors.primaryDark,

  border: `1px solid ${colors.glassBorderStrong}`,
  borderRadius: "14px",

  marginX: "0px",

  boxShadow: "0 9px 24px rgba(219,39,119,.10), 0 5px 16px rgba(124,58,237,.08), inset 0 1px 0 rgba(255,255,255,.96)",

  transform: "translateX(2px)",

  transition: transitions.menu,

  zIndex: 2,

  _hover: {
    bg: gradients.sidebarActive,
    color: colors.primaryDark,
    transform: "translateX(2px)",
    boxShadow: "0 12px 28px rgba(219,39,119,.14), 0 6px 18px rgba(124,58,237,.11), inset 0 1px 0 rgba(255,255,255,.98)",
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
  display: { base: "none", lg: "block" },
  transition: transitions.normal,
};

export default {
  sidebarContainer,
  sidebarWrapper,
  sidebarCollapsed,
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
