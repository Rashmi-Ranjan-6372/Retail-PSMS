const formRow = {
  display: "flex",
  gap: "20px",
  flexWrap: "wrap",
};

export default formRow;
// Fit fields to the available space inside either a dialog or a page.
export const fieldGrid = {
  templateColumns: "repeat(auto-fit, minmax(min(100%, 13rem), 1fr))",
  gap: 4,
  minW: 0,
  sx: { "& > *": { minW: 0 } },
};

export const responsiveForm = {
  minW: 0,
  overflowWrap: "anywhere",
  "& input, & select, & textarea": { minW: 0, maxW: "100%", scrollMarginBlock: "8rem" },
  "& > *": { minW: 0 },
};

export const formActions = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: { base: 2, md: 3 },
  py: 3,
  px: { base: 0, md: 3 },
  bg: "chakra-body-bg",
  borderTopWidth: "1px",
  position: { base: "static", md: "sticky" },
  bottom: 0,
  zIndex: 2,
  "@media (max-height: 480px)": { position: "static" },
};
