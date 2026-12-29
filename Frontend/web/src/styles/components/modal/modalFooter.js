import { colors } from "../../common/colors";

const modalFooter = {
  borderTop: `1px solid ${colors.borderLight}`,
  flexShrink: 0,
  px: { base: 3, sm: 4, md: 5, "2xl": 6 },
  py: "clamp(10px, 2vh, 18px)",
  display: "flex",
  flexWrap: "wrap",
  justifyContent: "flex-end",
  gap: { base: 2, md: 3 },
  "& > *": { minW: 0, maxW: "100%" },
  "& button": { maxW: "100%", whiteSpace: "normal", lineHeight: "short", fontSize: "sm" },
  "@media (max-width: 480px), (max-height: 480px)": {
    py: 2,
    "& > button": { flex: "1 1 96px", minW: 0, h: "auto", minH: "38px", px: 2, py: 2, fontSize: "13px" },
  },
};

export default modalFooter;
