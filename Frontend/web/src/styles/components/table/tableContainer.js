import { colors, shadows, gradients } from "../../common/colors";
import { radius } from "../../common/spacing";

const tableContainer = {
  width: "100%",
  minW: 0,
  maxW: "100%",
  overflow: "auto",
  maxH: "min(68dvh, 52rem)",
  "@media print": { maxH: "none", overflow: "visible", "& th": { position: "static" } },
  scrollPaddingTop: "56px",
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
