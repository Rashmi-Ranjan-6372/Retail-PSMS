import { colors } from "../../common/colors";
import { radius } from "../../common/spacing";

const border = "1px solid " + colors.borderLight;

export const expiryTabs = {
  display: "grid",
  gridTemplateColumns: { base: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" },
  gap: 1, p: 1, bg: colors.backgroundSecondary, border, borderRadius: radius.glass,
  "& [role=tab]": {
    gap: 2, px: 2, py: 3, minH: "46px", fontSize: { base: "sm", lg: "md" },
    fontWeight: 600, borderRadius: radius.lg, color: colors.textSecondary, lineHeight: "short",
    _hover: { bg: colors.surface },
    _selected: { bg: colors.primary, color: "white", _hover: { bg: colors.primaryDark } },
  },
  "@media print": { display: "none" },
};

export const expiryFilters = {
  display: "grid", alignItems: "center", gap: 3, mb: 4,
  gridTemplateColumns: { base: "minmax(0, 1fr)", md: "minmax(0, 1fr) auto" },
  "& > *": { minW: 0 },
};

export const expirySummary = {
  border, bg: colors.backgroundSecondary, borderRadius: radius.lg, p: 4,
  fontSize: "sm", lineHeight: "tall", overflowWrap: "anywhere",
};

// Use the panel width so a wide sidebar never squeezes the columns together.
export const expiryPanel = {
  containerType: "inline-size",
  minW: 0, px: 0, py: 5,
  "& td": { verticalAlign: "middle", fontVariantNumeric: "tabular-nums", lineHeight: "short" },
  "& td[data-column]": { overflowWrap: "anywhere" },
  "& td[data-column=quantity], & td[data-column=cost], & td[data-column=credit], & td[data-column=loss], & td[data-column=total_loss]": {
    whiteSpace: "nowrap", textAlign: "right", fontWeight: 600,
  },
  "& td[data-column=loss], & td[data-column=total_loss]": { color: colors.textDanger },
  "@container (min-width: 921px)": {
    "& td[data-column=notes], & td[data-column=remarks]": { minW: "118px", maxW: "240px" },
    "& td[data-column=product], & td[data-column=product_name]": { minW: "140px" },
    "& td[data-column=expiry]": { whiteSpace: "nowrap" },
  },
  "@container (max-width: 920px)": {
    "& table, & tbody": { display: "block", width: "100%" },
    "& thead": { position: "absolute", width: "1px", height: "1px", overflow: "hidden", clipPath: "inset(50%)" },
    "& tbody tr": { display: "block", p: 4 },
    "& tbody tr + tr": { borderTop: border },
    "& tbody td[data-column]": {
      display: "flex", justifyContent: "space-between", alignItems: "center",
      gap: 3, textAlign: "right", border: 0, p: 0, py: 1.5,
      _before: { content: "attr(data-label)", flexShrink: 0, fontSize: "xs", fontWeight: 600, color: colors.textLight },
    },
    "& tbody td[data-column=actions]": {
      pt: 2, mt: 2, borderTop: border,
    },
  },
};
