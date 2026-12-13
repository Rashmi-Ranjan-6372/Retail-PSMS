const modalBody = {
  minW: 0,
  minH: 0,
  overflowY: "auto",
  "@media (max-height: 320px)": { flex: "none", overflow: "visible" },
  overflowWrap: "anywhere",
  px: { base: 4, md: 6 },
  py: "clamp(10px, 2vh, 20px)",
};

export default modalBody;