import { colors } from "../../common/colors";

const modalHeader = {
  borderBottom: `1px solid ${colors.borderLight}`,
  flexShrink: 0,
  pl: { base: 3, sm: 4, md: 5, "2xl": 6 },
  pr: "56px",
  overflowWrap: "anywhere",
  py: "clamp(10px, 2vh, 18px)",
  fontSize: { base: "16px", md: "17px", "2xl": "18px" },
  fontWeight: "600",
  color: colors.textPrimary,
};

export default modalHeader;
