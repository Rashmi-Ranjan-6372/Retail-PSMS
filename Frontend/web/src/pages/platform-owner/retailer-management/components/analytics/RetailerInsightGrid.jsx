import { Grid } from "@chakra-ui/react";
import {
  FaCalendarAlt,
  FaChartLine,
  FaCheckCircle,
  FaStore,
  FaUsers,
} from "react-icons/fa";
import { colors } from "../../../../../styles/common/colors";
import { formatAnalyticsDate } from "../../hooks/retailerAnalyticsUtils";
import RetailerInsightCard from "./RetailerInsightCard";

const RetailerInsightGrid = ({
  filteredRetailers,
  recentRegistrations,
  expiringSoon,
  activeRetailers,
  inactiveRetailers,
  mostUsedRetailers,
}) => (
  <Grid
    templateColumns={{
      base: "1fr",
      md: "repeat(2, minmax(0, 1fr))",
      "2xl": "repeat(3, minmax(0, 1fr))",
    }}
    gap={4}
  >
    <RetailerInsightCard
      title="Recently registered"
      subtitle="Newest retailer accounts on the platform."
      icon={FaCalendarAlt}
      color={colors.primary}
      tint={colors.mintTint}
      retailers={recentRegistrations}
      metric={(retailer) => formatAnalyticsDate(retailer.created_at)}
      emptyMessage="No registration dates are available."
    />
    <RetailerInsightCard
      title="Expiring soon"
      subtitle="Subscriptions expiring in the next 30 days."
      icon={FaCalendarAlt}
      color={colors.warningDark}
      tint={colors.amberTint}
      retailers={expiringSoon}
      metric={(retailer) => formatAnalyticsDate(retailer.expiry_date)}
      emptyMessage="No subscriptions expire in the next 30 days."
    />
    <RetailerInsightCard
      title="Active retailers"
      subtitle={`${filteredRetailers.filter((retailer) => retailer.is_active).length} active account(s).`}
      icon={FaCheckCircle}
      color={colors.success}
      tint={colors.successBg}
      retailers={activeRetailers}
      metric={(retailer) => `${Number(retailer.current_users || 0)} users`}
      emptyMessage="There are no active retailers in this selection."
    />
    <RetailerInsightCard
      title="Inactive retailers"
      subtitle={`${filteredRetailers.filter((retailer) => !retailer.is_active).length} inactive account(s).`}
      icon={FaStore}
      color={colors.danger}
      tint={colors.dangerBg}
      retailers={inactiveRetailers}
      metric={(retailer) => `${Number(retailer.current_users || 0)} users`}
      emptyMessage="There are no inactive retailers in this selection."
    />
    <RetailerInsightCard
      title="Frequently used retailers"
      subtitle="Ranked by registered user count; session activity is not available in the current API."
      icon={FaUsers}
      color={colors.violetAccent}
      tint={colors.violetTint}
      retailers={mostUsedRetailers}
      metric={(retailer) => `${Number(retailer.current_users || 0)} users`}
      emptyMessage="No retailer user counts are available."
    />
    <RetailerInsightCard
      title="Highest income"
      subtitle="Retailer-wide sales totals are not exposed to this platform-owner view."
      icon={FaChartLine}
      color={colors.secondary}
      tint={colors.infoBg}
      emptyMessage="Income ranking needs an existing platform-owner sales summary endpoint. No income estimates are shown."
      metric={() => ""}
    />
  </Grid>
);

export default RetailerInsightGrid;
