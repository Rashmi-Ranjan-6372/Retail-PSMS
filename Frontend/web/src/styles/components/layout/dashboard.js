import { colors } from "../../common/colors";
import { slideUp } from "../../common/animations";
import {
  statCard,
  statTitle,
  statValue,
} from "../cards/statCard";

export const dashboardWrapper = {
  w: "100%",
  minH: "100%",
  minW: 0,
  p: { base: 4, md: 5, xl: 6 },
};

export const dashboardHeader = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  flexWrap: "wrap",
  gap: "16px",
  mb: { base: 5, md: 6, xl: 8 },
};

export const dashboardTitle = {
  fontSize: { base: "24px", md: "24px", lg: "26px", xl: "28px" },
  fontWeight: "700",
  color: colors.textPrimary,
  animation: `${slideUp} 450ms cubic-bezier(0.2, 0.75, 0.25, 1) both`,
};

export const dashboardSubtitle = {
  mt: 1,
  fontSize: "14px",
  color: colors.textSecondary,
};

export const dashboardActions = {
  display: "flex",
  alignItems: "center",
  gap: "12px",
  flexWrap: "wrap",
};

export default {
  dashboardWrapper,
  dashboardHeader,
  dashboardTitle,
  dashboardSubtitle,
  dashboardActions,
  statCard,
  statTitle,
  statValue,
};
