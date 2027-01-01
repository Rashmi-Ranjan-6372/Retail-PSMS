import { colors, shadows, gradients } from "../../common/colors";
import { radius } from "../../common/spacing";

const tableContainer = {
  width: "100%",
  minW: 0,
  maxW: "100%",
  overflowX: "auto",
  scrollbarWidth: "thin",
  "&::-webkit-scrollbar": { height: "8px" },
  "&::-webkit-scrollbar-thumb": { bg: colors.border, rounded: "full" },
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
export function responsiveTableContainer(columnCount, containerName) {
  const compact = containerName
    ? `@container ${containerName} (width < ${Math.max(600, columnCount * 124)}px)`
    : "@media screen and (width < 600px)";
  return {
    ...tableContainer,
    "& th button svg": { flexShrink: 0 },
    "@media screen and (min-width: 600px)": {
      "& > table": { minW: Math.max(1, columnCount) * 104 + "px" },
      "& th, & th button": { whiteSpace: "normal", lineHeight: "short" },
      "& td": { overflowWrap: "break-word" },
    },
    "@media screen and (min-width: 600px) and (max-width: 1535px)": {
      "& th, & td": { px: 2, py: 2, fontSize: "13px" },
      "& th": { fontSize: "12px", letterSpacing: "normal" },
      "& th button svg": { ml: 1 },
    },
    [compact]: {
      "& > table": { minW: 0 },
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
  };
}
