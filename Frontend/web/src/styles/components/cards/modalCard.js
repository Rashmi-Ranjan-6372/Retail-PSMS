import { colors, shadows } from "../../common/colors";
import { breakpoints } from "../../common/spacing";
import { cardBase } from "./cardBase";

export const glassCard = {
  ...cardBase,
  position: "relative",
  zIndex: 2,
  width: "100%",
  maxW: "480px",
  p: {
    base: "28px",
    md: "40px",
  },
  bg: colors.glassStrong,
  backdropFilter: "blur(24px)",
  WebkitBackdropFilter: "blur(24px)",
  border: `1px solid ${colors.glassBorderStrong}`,
  borderRadius: "24px",
  boxShadow: shadows.glassStrong,
  transition: "all .3s ease",
  _hover: {
    transform: "translateY(-4px)",
    boxShadow: shadows.glassStrong,
  },
};

export const modalCard = {
  ...cardBase,
  p: "30px",
  borderRadius: "16px",
  boxShadow: shadows.modal,
};

export const loginCard = {
  ...glassCard,
  overflowWrap: "anywhere",
  [`@media screen and (min-width: ${breakpoints.md}) and (max-width: ${breakpoints["2xl"]}), screen and (min-width: ${breakpoints.md}) and (max-height: 800px)`]: {
    "--login-spacing": "clamp(16px, 3dvh, 24px)",
    "--login-gap": "clamp(14px, 2.4dvh, 18px)",
    "--login-link-gap": "0px",
    maxW: "clamp(380px, 32vw, 440px)",
    px: "clamp(24px, 2.5vw, 36px)",
    py: "clamp(18px, 4dvh, 34px)",
    "& .chakra-heading": { fontSize: "clamp(22px, 1.9vw, 28px)" },
    "& .chakra-input, & button[type=submit]": {
      h: "clamp(44px, 6.5dvh, 50px)",
      fontSize: "14px",
    },
    "& .chakra-link, & p": { fontSize: "14px" },
  },
};

export default {
  glassCard,
  modalCard,
  loginCard,
};
