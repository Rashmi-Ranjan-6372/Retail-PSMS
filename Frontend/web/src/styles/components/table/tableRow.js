import { colors } from "../../common/colors";

const tableRow = {
  transition: "background-color 150ms",
  "&:nth-of-type(even)": { bg: "var(--app-background-light)" },

  "&:is(:hover, :focus-within)": {
    bg: colors.primaryBg,
  },
};

export default tableRow;
