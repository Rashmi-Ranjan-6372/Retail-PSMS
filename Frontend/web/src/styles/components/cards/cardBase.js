import { colors, shadows, gradients } from "../../common/colors";
import transitions from "../../common/transitions";
import { radius } from "../../common/spacing";

// Stagger siblings without making large grids wait for every preceding card.
export const cardEntrance = (delay) => ({
  "@media screen and (prefers-reduced-motion: no-preference)": {
    animation: "psms-card-enter 300ms cubic-bezier(.2, .8, .2, 1) backwards",
    ...(delay ? { animationDelay: `min(280ms, ${delay})` } : {
      "&:nth-of-type(2)": { animationDelay: "35ms" },
      "&:nth-of-type(3)": { animationDelay: "70ms" },
      "&:nth-of-type(4)": { animationDelay: "105ms" },
      "&:nth-of-type(n+5)": { animationDelay: "140ms" },
    }),
  },
});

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
  ...cardEntrance(),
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
  _dark: { _hover: { bg: colors.glassHover } },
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
