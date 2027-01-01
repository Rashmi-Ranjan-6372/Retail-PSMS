
import { colors, shadows, borders, gradients } from "../../common/colors";
import transitions from "../../common/transitions";
import { logoFloat } from "../../common/animations";

const sidebarWidth = { base: "100%", xl: "224px", "2xl": "260px" };
const sidebarHeaderHeight = { base: "88px", lg: "100px", "2xl": "112px" };

export const sidebarContainer = {
  display: "flex",
  flexDirection: "column",

  width: sidebarWidth,
  minWidth: sidebarWidth,
  maxWidth: sidebarWidth,

  height: "100%",
  minHeight: 0,
  maxHeight: "100%",

  flexShrink: 0,

  bg: gradients.glass,
  _dark: { bg: "var(--app-sidebar)" },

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
  flexDirection: "column",
  gap: 1,
  display: "flex",
  justifyContent: "center",
  alignItems: "center",

  minH: sidebarHeaderHeight,
  height: sidebarHeaderHeight,
  flexShrink: 0,

  bg: colors.glassHeader,

  borderBottom: borders.glass,
};

export const sidebarLogoWrapper = {
  width: { base: "38px", md: "46px", lg: "52px", "2xl": "64px" },
  height: { base: "38px", md: "46px", lg: "52px", "2xl": "64px" },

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
  width: { base: "30px", md: "36px", lg: "42px", "2xl": "50px" },
  height: { base: "30px", md: "36px", lg: "42px", "2xl": "50px" },
  objectFit: "contain",
};

export const sidebarMenuWrapper = {
  flex: 1,
  minHeight: 0,
  height: "100%",

  overflowY: "auto",
  overflowX: "hidden",

  py: { base: 3, "2xl": 5 },
  px: { base: 1, md: 2, "2xl": 3 },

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
  py: "8px",

  pl: { base: "8px", md: "12px", "2xl": "16px" },
  pr: { base: "8px", md: "12px", "2xl": "16px" },

  borderRadius: "14px",

  cursor: "pointer",
  userSelect: "none",

  position: "relative",

  color: colors.textPrimary,
  transition: transitions.normal,

  _hover: {
    bg: colors.glassHover,
    color: colors.textAccent,
    transform: "translateX(3px)",
  },
};

export const sidebarItemContent = {
  display: "flex",
  alignItems: "center",
  gap: "10px",
  justifyContent: "flex-start",

  flex: 1,
  minWidth: 0,
};

export const sidebarItemText = {
  fontSize: "13.5px",
  fontWeight: "600",

  color: "inherit",
  display: "block",

  whiteSpace: "normal",
  overflowWrap: "anywhere",
  lineHeight: 1.35,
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
  color: colors.textAccent,
};

export const sidebarActive = {
  _dark: {
    borderColor: "var(--app-accent-edge)",
    boxShadow: "inset 3px 0 var(--app-text-accent), 0 4px 16px #02071233",
    _hover: { boxShadow: "inset 3px 0 var(--app-text-accent), var(--app-shadow-primary)" },
  },
  bg: gradients.sidebarActive,
  color: colors.textAccentStrong,

  border: `1px solid ${colors.glassBorderStrong}`,
  borderRadius: "14px",

  marginX: "0px",

  boxShadow: "0 9px 24px rgba(219,39,119,.10), 0 5px 16px rgba(124,58,237,.08), inset 0 1px 0 rgba(255,255,255,.96)",

  transform: "translateX(2px)",

  transition: transitions.menu,

  zIndex: 2,

  _hover: {
    bg: gradients.sidebarActive,
    color: colors.textAccentStrong,
    transform: "translateX(2px)",
    boxShadow: "0 12px 28px rgba(219,39,119,.14), 0 6px 18px rgba(124,58,237,.11), inset 0 1px 0 rgba(255,255,255,.98)",
  },
};

export const sidebarInactive = {
  bg: "transparent",
  color: colors.textPrimary,

  _hover: {
    bg: colors.glassHover,
    color: colors.textAccent,
  },
};


export const sidebarSubMenu = {
  mt: "2px",
  ml: "6px",
  pl: "4px",

  borderLeft: `2px solid ${colors.primaryTransparent}`,
};


export const sidebarChevron = {
  fontSize: "12px",
  color: colors.textMuted,

  flexShrink: 0,
  display: "block",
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
