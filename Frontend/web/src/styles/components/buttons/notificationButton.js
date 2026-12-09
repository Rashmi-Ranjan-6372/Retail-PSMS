import { colors, shadows, gradients } from "../../common/colors";
import { radius } from "../../common/spacing";

export const notificationButton = {
  position: "relative",
  borderRadius: radius.glass,
  width: "40px",
  height: "40px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  bg: gradients.glass,
  border: `1px solid ${colors.glassBorderStrong}`,
  boxShadow: shadows.glassSoft,
  backdropFilter: "blur(12px)",
  WebkitBackdropFilter: "blur(12px)",
  cursor: "pointer",
  transition: "0.2s",

  _hover: {
    bg: colors.glassStrong,
    boxShadow: shadows.glass,
    transform: "translateY(-1px)",
  },
};

export default notificationButton;
