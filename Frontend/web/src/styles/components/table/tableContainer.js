import { colors, shadows, gradients } from "../../common/colors";
import { radius } from "../../common/spacing";

const tableContainer = {
  width: "100%",
  minW: 0,
  maxW: "100%",
  overflowX: "auto",
  scrollbarWidth: "none",
  "&::-webkit-scrollbar": { display: "none" },
  "@media print": { overflow: "visible", "& th": { position: "static" } },
  overscrollBehaviorX: "contain",
  WebkitOverflowScrolling: "touch",
  bg: gradients.glass,
  border: `1px solid ${colors.glassBorder}`,
  borderRadius: radius.glass,
  boxShadow: shadows.glassSoft,
  backdropFilter: "blur(16px)",
  WebkitBackdropFilter: "blur(16px)",
};

export default tableContainer;

// Keep sort controls accessible when each row switches to labeled fields.
export function responsiveTableContainer(columnCount) {
  const breakpoint = Math.max(760, Math.min(1360, columnCount * 132));
  return {
    ...tableContainer,
    containerType: "inline-size",
    "& th, & th button": { whiteSpace: "normal", lineHeight: "short" },
    "& th button svg": { flexShrink: 0 },
    "& td": { overflowWrap: "anywhere" },
    "@media screen": {
      [`@container (max-width: ${breakpoint}px)`]: {
        "& > table, & > table > thead, & > table > tbody": { display: "block" },
        "& thead tr": { display: "flex", flexWrap: "wrap", p: 2, gap: 1 },
        "& thead th": {
          position: "static", p: 2, rounded: "md", boxShadow: "none",
          fontSize: "xs", whiteSpace: "normal",
        },
        "& tbody tr": { display: "block", py: 2, borderTopWidth: "1px", borderColor: colors.border },
        "& td[data-label]": {
          display: "flex", gap: 3, alignItems: "center", justifyContent: "space-between",
          py: 1.5, px: 4, border: "none", textAlign: "right", overflowWrap: "anywhere",
          "&::before": {
            content: "attr(data-label)", fontWeight: "medium", color: colors.textSecondary,
            fontSize: "xs", textAlign: "left", flexShrink: 0, maxW: "42%",
          },
          "& > *": { minW: 0, maxW: "100%" },
        },
        "& th, & td": { width: "auto !important", minWidth: "0 !important", maxWidth: "none !important" },
      },
    },
  };
}
