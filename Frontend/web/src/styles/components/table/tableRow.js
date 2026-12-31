const tableRow = {
  transition: "background-color 150ms",
  "&:nth-of-type(even)": { bg: "var(--app-background-light)" },

  "&:is(:hover, :focus-within)": {
    bg: "rgba(13, 148, 136, 0.065)",
  },
};

export default tableRow;
