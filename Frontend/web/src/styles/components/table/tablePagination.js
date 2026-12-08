import { colors } from "../../common/colors";

const tablePagination = {
  display: "flex",
  flexDirection: "row",
  justifyContent: "center",
  alignItems: "center",
  flexWrap: "nowrap",
  gap: "16px",
  width: "100%",
  mt: "20px",
  pt: "16px",
  borderTop: `1px solid ${colors.borderLight}`,

  "& button": {
    flexShrink: 0,
    whiteSpace: "nowrap",
  },
};

export default tablePagination;