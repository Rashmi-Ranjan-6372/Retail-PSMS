const tableRow = {
  transition: "background-color 150ms",
  "&:nth-of-type(even)": { bg: "var(--app-background-light)" },

  "&:is(:hover, :focus-within)": {
    _dark: { bg: "color-mix(in srgb, var(--app-text-accent) 13%, var(--app-surface))" },
    bg: "rgba(13, 148, 136, 0.065)",
  },
};

export default tableRow;
