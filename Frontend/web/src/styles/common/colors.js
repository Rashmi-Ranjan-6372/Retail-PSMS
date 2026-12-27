// src/styles/common/colors.js

export const colors = {
  // Primary
  primary: "#0F766E",
  primaryDark: "#115E59",
  primaryLight: "#14B8A6",
  primaryBg: "var(--app-primary-bg, #CCFBF1)",

  // Secondary
  secondary: "#2563EB",
  secondaryDark: "#1D4ED8",
  secondaryLight: "#60A5FA",

  // Success
  success: "#16A34A",
  successDark: "#15803D",
  successLight: "#22C55E",
  successBg: "var(--app-success-bg, #DCFCE7)",

  // Danger
  danger: "#DC2626",
  dangerDark: "#B91C1C",
  dangerLight: "#EF4444",
  dangerBg: "var(--app-danger-bg, #FEF2F2)",

  // Warning
  warning: "#D97706",
  warningDark: "#B45309",
  warningLight: "#F59E0B",
  warningBg: "var(--app-warning-bg, #FEF3C7)",

  // Info
  info: "#2563EB",
  infoDark: "#1D4ED8",
  infoLight: "#60A5FA",
  infoBg: "var(--app-info-bg, #DBEAFE)",

  // Text
  text: "var(--app-text-primary, #1E293B)",
  textPrimary: "var(--app-text-primary, #1E293B)",
  textSecondary: "var(--app-text-secondary, #334155)",
  textLight: "var(--app-text-light, #64748B)",
  textMuted: "var(--app-text-muted, #94A3B8)",
  textWhite: "#FFFFFF",

  // Foregrounds follow the theme independently of solid fills and gradients.
  textAccent: "var(--app-text-accent, #0F766E)",
  textAccentStrong: "var(--app-text-accent-strong, #115E59)",
  textSuccess: "var(--app-text-success, #16A34A)",
  textDanger: "var(--app-text-danger, #DC2626)",
  textWarning: "var(--app-text-warning, #D97706)",
  textWarningDark: "var(--app-text-warning, #B45309)",
  textInfo: "var(--app-text-info, #2563EB)",

  // Background
  background: "var(--app-background, #F4FBF9)",
  backgroundSecondary: "var(--app-background-secondary, #E8F7F4)",
  backgroundLight: "var(--app-background-light, #EAF4F2)",
  backgroundDark: "var(--app-background-dark, #DDECE9)",

  // Pastel accents used by the glass dashboard surfaces
  roseTint: "#FFE4EA",
  violetTint: "#EDE9FE",
  mintTint: "#CCFBF1",
  amberTint: "#FEF3C7",
  roseAccent: "#DB2777",
  violetAccent: "#7C3AED",
  roseGlow: "rgba(244,114,182,.15)",
  mintGlow: "rgba(45,212,191,.14)",

  // Base Colors
  white: "#FFFFFF",
  surface: "var(--app-surface, #FFFFFF)",
  black: "#000000",
  transparent: "transparent",

  // Borders
  border: "var(--app-border, #C8DDD8)",
  borderLight: "var(--app-border-light, #DDEBE8)",
  borderDark: "var(--app-border-dark, #91B2AB)",

  // Glassmorphism
  glass: "var(--app-glass, rgba(255,255,255,0.76))",
  glassStrong: "var(--app-glass-strong, rgba(255,255,255,0.90))",
  glassLight: "var(--app-glass-light, rgba(255,255,255,0.68))",
  glassMedium: "var(--app-glass-medium, rgba(255,255,255,0.52))",
  glassDark: "var(--app-glass-dark, rgba(255,255,255,0.34))",

  glassHover: "var(--app-glass-hover, rgba(255,255,255,0.66))",
  glassActive: "var(--app-glass-active, rgba(255,255,255,0.78))",
  glassHeader: "var(--app-glass-header, rgba(255,255,255,0.58))",

  glassBorder: "var(--app-glass-border, rgba(255,255,255,0.76))",
  glassBorderStrong: "var(--app-glass-border-strong, rgba(255,255,255,0.96))",

  // Overlays
  overlay: "var(--app-modal-overlay, rgba(15,23,42,.36))",
  overlayDark: "rgba(0,0,0,.45)",

  // Transparent Theme Colors
  primaryTransparent: "rgba(15,118,110,.22)",
  primaryGrid: "rgba(15,118,110,.045)",
  secondaryTransparent: "rgba(37,99,235,.18)",

  // Gray Scale
  gray50: "var(--app-gray-50, #F8FAFC)",
  gray100: "var(--app-gray-100, #F1F5F9)",
  gray200: "var(--app-gray-200, #E2E8F0)",
  gray300: "var(--app-gray-300, #CBD5E1)",
  gray400: "var(--app-gray-400, #94A3B8)",
  gray500: "var(--app-gray-500, #64748B)",
  gray600: "var(--app-gray-600, #475569)",
  gray700: "var(--app-gray-700, #334155)",
  gray800: "var(--app-gray-800, #1E293B)",
  gray900: "var(--app-gray-900, #0F172A)",
};

export const shadows = {
  primary: "var(--app-shadow-primary, 0 8px 20px rgba(15,118,110,.22), inset 0 1px 0 rgba(255,255,255,.20))",
  primaryHover: "var(--app-shadow-primary-hover, 0 12px 28px rgba(15,118,110,.30), inset 0 1px 0 rgba(255,255,255,.24))",

  card: "var(--app-shadow-card, 0 10px 28px rgba(15,23,42,.07), 0 2px 8px rgba(15,118,110,.04), inset 0 1px 0 rgba(255,255,255,.92))",
  cardHover: "var(--app-shadow-card-hover, 0 18px 38px rgba(15,23,42,.11), 0 5px 14px rgba(15,118,110,.08), inset 0 1px 0 rgba(255,255,255,.98))",

  glass: "var(--app-shadow-glass, 0 18px 46px rgba(15,118,110,.14), 0 4px 12px rgba(37,99,235,.04), inset 0 1px 0 rgba(255,255,255,.96))",
  glassSoft: "var(--app-shadow-glass-soft, 0 12px 32px rgba(15,118,110,.10), 0 3px 9px rgba(15,23,42,.04), inset 0 1px 0 rgba(255,255,255,.92))",
  glassStrong: "var(--app-shadow-glass-strong, 0 26px 64px rgba(15,23,42,.18), 0 8px 20px rgba(15,118,110,.08), inset 0 1px 0 rgba(255,255,255,.98))",

  modal: "var(--app-shadow-modal, 0 28px 72px rgba(15,23,42,.24), inset 0 1px 0 rgba(255,255,255,.96))",
  sidebar: "var(--app-shadow-sidebar, 8px 0 32px rgba(15,23,42,.06), 1px 0 0 rgba(255,255,255,.78))",
  dropdown: "var(--app-shadow-dropdown, 0 16px 36px rgba(15,23,42,.16), inset 0 1px 0 rgba(255,255,255,.96))",

  inputFocus: "0 0 0 4px rgba(15,118,110,.14)",

  table: "0 2px 8px rgba(0,0,0,.05)",
  hover: "0 8px 20px rgba(0,0,0,.10)",

  none: "none",
};

export const borders = {
  light: `1px solid ${colors.borderLight}`,
  normal: `1px solid ${colors.border}`,
  dark: `1px solid ${colors.borderDark}`,

  primary: `1px solid ${colors.primary}`,
  success: `1px solid ${colors.success}`,
  danger: `1px solid ${colors.danger}`,
  warning: `1px solid ${colors.warning}`,
  info: `1px solid ${colors.info}`,

  glass: `1px solid ${colors.glassBorder}`,
  glassStrong: `1px solid ${colors.glassBorderStrong}`,
};

export const gradients = {
  primary:
    `var(--workspace-gradient, linear-gradient(135deg,${colors.primaryDark} 0%,${colors.primary} 55%,${colors.primaryLight} 100%))`,

  secondary:
    `linear-gradient(135deg,${colors.secondaryDark} 0%,${colors.secondary} 55%,${colors.secondaryLight} 100%)`,

  background: "var(--app-background-gradient, linear-gradient(135deg,#F4FBF9 0%,#E8F7F4 55%,#EAF3FF 100%))",

  dashboardGlass: "var(--app-dashboard-gradient, radial-gradient(ellipse at 9% 92%, rgba(244,114,182,.22) 0%, transparent 34%), radial-gradient(ellipse at 48% 46%, rgba(167,139,250,.18) 0%, transparent 34%), radial-gradient(ellipse at 82% 78%, rgba(45,212,191,.20) 0%, transparent 35%), radial-gradient(ellipse at 100% 10%, rgba(251,191,36,.16) 0%, transparent 28%), linear-gradient(135deg,#FFFFFF 0%,#F8FAFF 54%,#FFFCFA 100%))",

  glass: "var(--app-glass-gradient, linear-gradient(145deg,rgba(255,255,255,.82) 0%,rgba(255,255,255,.66) 52%,rgba(232,247,244,.52) 100%))",

  sidebarActive: "var(--app-sidebar-active, linear-gradient(135deg,rgba(255,228,234,.88) 0%,rgba(237,233,254,.78) 100%))",

  action:
    `linear-gradient(135deg,rgba(20,184,166,.90) 0%,${colors.primary} 58%,${colors.primaryDark} 100%)`,

  success:
    "linear-gradient(135deg,#16A34A,#22C55E)",

  danger:
    "linear-gradient(135deg,#DC2626,#EF4444)",
};

export default {
  colors,
  shadows,
  borders,
  gradients,
};
