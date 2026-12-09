import selectInput from "../inputs/selectInput";

const statusFilter = {
  ...selectInput,
  width: "100%",
  height: "42px",
  pt: 0,
  pb: 0,
  fontSize: "14px",
  _hover: {
    ...selectInput._hover,
  },
  _focusVisible: {
    ...selectInput._focusVisible,
  },
};

export default statusFilter;
