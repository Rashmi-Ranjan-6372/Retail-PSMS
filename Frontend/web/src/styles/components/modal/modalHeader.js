import { colors } from "../../common/colors";

const modalHeader = {
  borderBottom: `1px solid ${colors.borderLight}`,
  flexShrink: 0,
  px: { base: 4, md: 6 },
  pr: "56px",
  overflowWrap: "anywhere",
  py: "clamp(10px, 2vh, 18px)",
  fontSize: { base: "16px", md: "18px" },
  fontWeight: "600",
  color: colors.textPrimary,
};

export default modalHeader;