import { colors, shadows, borders } from "../../common/colors";
import { radius, spacing } from "../../common/spacing";
import transitions from "../../common/transitions";
import { slideUp } from "../../common/animations";

const createStatCardStyle = ({
  accentColor = colors.primary,
  accentBackground = colors.primaryBg,
  animationDelay = "0ms",
} = {}) => ({
  position: "relative",
  minW: 0,
  minH: { base: "110px", xl: "124px", "2xl": "132px" },
  overflow: "hidden",
  borderRadius: radius.glass,
  border: borders.glass,
  borderColor: `${accentColor}35`,
  bg: `linear-gradient(145deg, ${accentBackground}D9 0%, rgba(255,255,255,.76) 88%)`,
  boxShadow: shadows.glassSoft,
  backdropFilter: "blur(18px)",
  WebkitBackdropFilter: "blur(18px)",
  p: { base: spacing.md, md: spacing.lg, "2xl": spacing.xl },
  transition: transitions.glassHover,
  animation: `${slideUp} 450ms cubic-bezier(0.2, 0.75, 0.25, 1) backwards`,
  animationDelay,
  _dark: {
    bg: `linear-gradient(145deg, ${accentColor}24 0%, rgba(37,38,32,.92) 88%)`,
    "--stat-highlight": `color-mix(in srgb, ${accentColor} 35%, white)`,
    // Keep the highlight near the icon so the label stays on a dark surface.
    _after: {
      top: 0,
      right: 0,
      w: "min(65%, 180px)",
      h: "100%",
      borderRadius: 0,
      filter: "none",
      bg: `radial-gradient(ellipse at top right,
        color-mix(in srgb, ${accentColor} 18%, white) 0%,
        color-mix(in srgb, ${accentColor} 32%, rgba(255,255,255,.52)) 34%,
        transparent 92%)`,
    },
    borderColor: `${accentColor}35`,
    boxShadow: "0 16px 38px rgba(0,0,0,.28), inset 0 1px 0 rgba(255,255,255,.08)",
  },
  _before: {
    content: '""',
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    w: "4px",
    bg: accentColor,
    opacity: 0.8,
  },
  _after: {
    content: '""',
    position: "absolute",
    top: "-34px",
    right: "-28px",
    w: "112px",
    h: "112px",
    borderRadius: radius.full,
    bg: `${accentBackground}B8`,
    filter: "blur(24px)",
    pointerEvents: "none",
  },
  _hover: {
    transform: "translateY(-4px)",
    borderColor: `${accentColor}70`,
    boxShadow: shadows.glass,
  },
});

export const statCard = createStatCardStyle();

export const statContent = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  position: "relative",
  zIndex: 1,
};

export const statTitle = {
  fontSize: "xs",
  color: colors.textLight,
  _dark: { color: colors.textPrimary },
  fontWeight: "700",
  letterSpacing: "0.04em",
  mb: spacing.sm,
};

export const statValue = {
  fontSize: { base: "xl", md: "2xl", "2xl": "3xl" },
  overflowWrap: "anywhere",
  lineHeight: 1,
  fontWeight: "800",
  fontVariantNumeric: "tabular-nums",
  _dark: { color: "var(--stat-highlight, white)" },
};

export const statIcon = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  boxSize: { base: "38px", md: "42px", "2xl": "50px" },
  flexShrink: 0,
  borderRadius: radius.glass,
  border: "1px solid",
  lineHeight: 0,
};

export const getStatCardStyle = createStatCardStyle;

export const getStatIconStyle = (accentColor, accentBackground) => ({
  background: `linear-gradient(145deg, ${colors.glassStrong}, ${accentBackground})`,
  color: accentColor,
  borderColor: `${accentColor}24`,
  boxShadow: `0 8px 18px ${accentColor}18, inset 0 1px 0 rgba(255,255,255,.9)`,
  _dark: {
    color: "var(--stat-highlight, white)",
    background: "rgba(24, 27, 30, .88)",
    borderColor: `${accentColor}35`,
    boxShadow: `0 8px 18px ${accentColor}18, inset 0 1px 0 rgba(255,255,255,.10)`,
  },
});

export default {
  statCard,
  statContent,
  statTitle,
  statValue,
  statIcon,
  getStatCardStyle,
  getStatIconStyle,
};
