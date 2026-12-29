const modalBody = {
  minW: 0,
  minH: "min(6rem, 25dvh)",
  overflowY: "auto",
  "@media (max-height: 320px)": { flex: "none", overflow: "visible" },
  overflowWrap: "anywhere",
  px: { base: 3, sm: 4, md: 5, "2xl": 6 },
  "& .chakra-form-control": { minW: 0 },
  "& .chakra-input:not([type=file]), & .chakra-select": {
    maxW: "100%",
    minW: 0,
    maxH: "clamp(40px, 6dvh, 50px)",
    fontSize: { base: "16px", md: "14px", "2xl": "15px" },
  },
  "& input, & textarea, & select": { scrollMarginBlock: "24px" },
  py: "clamp(10px, 2vh, 20px)",
};

export default modalBody;
