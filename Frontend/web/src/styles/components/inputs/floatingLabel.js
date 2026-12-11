import { colors } from "../../common/colors";

const floatingLabel = {
  position: "absolute",
  left: "15px",
  top: "50%",
  transform: "translateY(-50%)",
  color: colors.textSecondary,
  fontSize: "14px",
  fontWeight: "600",
  pointerEvents: "none",
  maxW: "calc(100% - 3rem)",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  transition: "top .2s ease, left .2s ease, font-size .2s ease, color .2s ease",
};

export default floatingLabel;
