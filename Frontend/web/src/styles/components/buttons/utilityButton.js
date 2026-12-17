import { colors } from "../../common/colors";
import { buttonBase } from "./buttonBase";

export const smallButton = {
  ...buttonBase,
  h: "36px",
  px: "14px",
  fontSize: "13px",
};

export const largeButton = {
  ...buttonBase,
  h: "56px",
  px: "28px",
  fontSize: "16px",
};

export const linkButton = {
  ...buttonBase,
  bg: "none",
  p: 0,
  h: "auto",
  color: colors.textAccent,

  _hover: {
    textDecoration: "underline",
    color: colors.textAccentStrong,
  },
};

export default {
  smallButton,
  largeButton,
  linkButton,
};
export const formButton = {
  width: { base: "100%", sm: "auto" },
  minW: 0,
  maxW: "100%",
  minH: "40px",
  h: "auto",
  py: 2,
  px: 4,
  fontSize: "13px",
  whiteSpace: "normal",
  lineHeight: "short",
};

export const choiceButton = {
  ...formButton,
  width: "100%",
  p: { base: 3, md: 5 },
  justifyContent: "flex-start",
  whiteSpace: "normal",
};

export const removeButton = {
  ...formButton,
  width: "auto",
  color: colors.danger,
  borderColor: colors.danger,
};
