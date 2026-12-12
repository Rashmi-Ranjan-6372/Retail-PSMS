import { colors, shadows, gradients } from "../../common/colors";
import transitions from "../../common/transitions";
import { slideUp } from "../../common/animations";
import { radius } from "../../common/spacing";

export const cardBase = {
  minW: 0,
  maxW: "100%",
  bg: gradients.glass,
  borderRadius: radius.glass,
  border: `1px solid ${colors.glassBorder}`,
  boxShadow: shadows.glassSoft,
  backdropFilter: "blur(18px)",
  WebkitBackdropFilter: "blur(18px)",
  transition: transitions.glassHover,
  animation: `${slideUp} 450ms cubic-bezier(0.2, 0.75, 0.25, 1) both`,
};

export const smallCard = {
  ...cardBase,
  p: "20px",

  _hover: {
    transform: "translateY(-2px)",
    boxShadow: shadows.glass,
  },
};

export const clickableCard = {
  ...cardBase,
  p: "20px",
  cursor: "pointer",

  _hover: {
    transform: "translateY(-2px)",
    borderColor: colors.glassBorderStrong,
    bg: gradients.glass,
    boxShadow: shadows.glass,
  },
};

export default {
  cardBase,
  smallCard,
  clickableCard,
};
