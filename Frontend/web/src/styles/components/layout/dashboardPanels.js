import { colors } from "../../common/colors";
import { radius, spacing } from "../../common/spacing";

export const tones = {
  teal: [colors.primary, colors.mintTint],
  blue: [colors.secondary, "#DBEAFE"],
  violet: [colors.violetAccent, colors.violetTint],
  amber: [colors.warningDark, colors.amberTint],
  rose: [colors.roseAccent, colors.roseTint],
  green: [colors.successDark, "#DCFCE7"],
};

export const chartPalette = [colors.primary, colors.violetAccent, colors.warningDark, colors.roseAccent, colors.textSecondary];
export const summaryPalette = [tones.rose, [colors.primaryDark, colors.mintTint], tones.violet, tones.amber];

export const panels = {
  top: {
    gap: spacing.lg, mb: spacing.lg,
    gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "minmax(0, 3fr) minmax(400px, 2fr)" },
    gridTemplateAreas: { base: '"actions" "chart"', lg: '"chart actions"' },
  },
  grid: {
    gap: spacing.lg, mb: spacing.xl,
    gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" },
  },
  card: { p: { base: spacing.md, md: spacing.lg, "2xl": spacing.xl } },
  content: { position: "relative", zIndex: 1 },
  titleRow: { alignItems: "center", justifyContent: "space-between", gap: spacing.sm, flexWrap: "wrap", mb: spacing.md },
  title: { alignItems: "center", gap: spacing.md },
  icon: {
    alignItems: "center", justifyContent: "center", flexShrink: 0, zIndex: 1,
    boxSize: "36px", color: colors.white, borderRadius: radius.lg,
  },
  navigation: { display: "flex", flexDirection: "column", minW: 0 },
  shortcut: {
    display: "flex", alignItems: "center", gap: spacing.sm, p: spacing.md,
    flexDirection: { base: "column", lg: "row" }, justifyContent: { base: "center", lg: "start" },
    textAlign: { base: "center", lg: "left" },
  },
  shortcutLabel: { fontSize: "sm", fontWeight: 700, zIndex: 1, overflowWrap: "anywhere" },
  row: { justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: "1px", pt: spacing.sm },
  value: { fontWeight: "semibold", color: colors.textAccentStrong },
  compactButton: { width: "auto", h: "38px", fontSize: "sm" },
  headerButton: { width: "auto", h: "40px" },
};
