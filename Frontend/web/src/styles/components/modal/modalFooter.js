import { colors } from "../../common/colors";

const modalFooter = {
  borderTop: `1px solid ${colors.borderLight}`,
  flexShrink: 0,
  px: { base: 4, md: 6 },
  py: "clamp(10px, 2vh, 18px)",
  display: "flex",
  flexWrap: "wrap",
  justifyContent: "flex-end",
  gap: { base: 2, md: 3 },
  "& > button": { maxW: "100%" },
};

export default modalFooter;