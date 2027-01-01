import { colors, shadows } from "../../common/colors";
import { radius, spacing } from "../../common/spacing";
import transitions from "../../common/transitions";
import { cardEntrance } from "./cardBase";

export const getInsightCardStyle = ({
  accentColor = colors.primary,
  accentTint = colors.mintTint,
  animationDelay,
} = {}) => ({
  position: "relative",
  minW: 0,
  overflow: "hidden",
  p: { base: spacing.md, md: spacing.lg },
  border: `1px solid ${accentColor}32`,
  borderRadius: radius.glass,
  background: `linear-gradient(145deg, ${accentTint}B8 0%, ${colors.glass} 48%, ${colors.glassLight} 100%)`,
  boxShadow: `${shadows.glassSoft}, inset 0 1px 0 rgba(255,255,255,.72)`,
  backdropFilter: "blur(18px) saturate(140%)",
  WebkitBackdropFilter: "blur(18px) saturate(140%)",
  transition: transitions.glassHover,
  ...cardEntrance(animationDelay),
  _before: {
    content: '""',
    position: "absolute",
    inset: "0 auto 0 0",
    width: "3px",
    background: `linear-gradient(180deg, ${accentColor}, ${accentTint})`,
    opacity: 0.8,
  },
  _after: {
    content: '""',
    position: "absolute",
    top: "-48px",
    right: "-44px",
    width: "132px",
    height: "132px",
    borderRadius: "full",
    background: accentTint,
    filter: "blur(34px)",
    opacity: 0.48,
    pointerEvents: "none",
  },
  _hover: {
    transform: "translateY(-3px)",
    borderColor: `${accentColor}65`,
    boxShadow: `0 20px 42px ${accentColor}1C, inset 0 1px 0 rgba(255,255,255,.84)`,
  },
  _dark: {
    background: `linear-gradient(145deg, ${accentColor}20 0%, var(--app-surface) 82%)`,
    borderColor: `${accentColor}35`,
    boxShadow: "0 16px 38px rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.05)",
    _hover: {
      background: `linear-gradient(145deg, ${accentColor}28 0%, var(--app-glass-hover) 82%)`,
      borderColor: `${accentColor}55`,
      boxShadow: "0 20px 42px rgba(0,0,0,.34), inset 0 1px 0 rgba(255,255,255,.07)",
    },
  },
});

export const insightCard = getInsightCardStyle();

export default insightCard;
