import {
  Box,
  Button,
  Flex,
  Grid,
  Icon,
  Spinner,
  VStack,
} from "@chakra-ui/react";
import {
  FaBuilding,
  FaChartLine,
  FaCheckCircle,
  FaRedo,
  FaStore,
  FaUsers,
} from "react-icons/fa";
import {
  BarChart,
  DonutChart,
  LineChart,
  PageHeader,
  PageNavigation,
  Text,
} from "../../../components/common";
import { colors } from "../../../styles/common/colors";
import { spacing } from "../../../styles/common/spacing";
import AnalyticsChartCard from "./components/analytics/AnalyticsChartCard";
import AnalyticsFilters from "./components/analytics/AnalyticsFilters";
import AnalyticsStatCard from "./components/analytics/AnalyticsStatCard";
import RetailerInsightGrid from "./components/analytics/RetailerInsightGrid";
import useRetailerAnalytics from "./hooks/useRetailerAnalytics";

const summaryCards = [
  {
    key: "retailers",
    label: "Retailers",
    icon: FaStore,
    color: colors.primaryDark,
    tint: colors.mintTint,
  },
  {
    key: "active",
    label: "Active accounts",
    icon: FaCheckCircle,
    color: colors.success,
    tint: colors.successBg,
  },
  {
    key: "users",
    label: "Registered users",
    icon: FaUsers,
    color: colors.violetAccent,
    tint: colors.violetTint,
  },
  {
    key: "branches",
    label: "Branches",
    icon: FaBuilding,
    color: colors.warningDark,
    tint: colors.amberTint,
  },
];

const RetailerAnalytics = () => {
  const analytics = useRetailerAnalytics();

  return (
    <Box>
      <PageNavigation />
      <PageHeader
        title="Retailer Analytics"
        subtitle="Monitor retailer growth, account health, subscriptions, users, and branch coverage."
      >
        <Button
          leftIcon={<FaRedo />}
          variant="outline"
          colorScheme="teal"
          onClick={analytics.loadAnalytics}
          isLoading={analytics.loading}
        >
          Refresh
        </Button>
      </PageHeader>

      <AnalyticsFilters
        period={analytics.period}
        onPeriodChange={analytics.setPeriod}
        planFilter={analytics.planFilter}
        onPlanChange={analytics.setPlanFilter}
        plans={analytics.plans}
      />

      {analytics.error ? (
        <Box
          p={5}
          borderRadius="xl"
          border="1px solid"
          borderColor={colors.danger}
          color={colors.danger}
          bg={colors.dangerBg}
        >
          {analytics.error}
        </Box>
      ) : analytics.loading ? (
        <Flex minH="40vh" justify="center" align="center">
          <Spinner size="xl" color={colors.primary} />
        </Flex>
      ) : (
        <VStack align="stretch" spacing={spacing.xl}>
          <Grid
            templateColumns={{
              base: "1fr",
              sm: "repeat(2, 1fr)",
              xl: "repeat(2, 1fr)",
              "2xl": "repeat(4, 1fr)",
            }}
            gap={4}
          >
            {summaryCards.map((item, index) => (
              <AnalyticsStatCard
                key={item.key}
                item={item}
                value={analytics.stats[item.key].toLocaleString()}
                index={index}
              />
            ))}
          </Grid>

          <Grid
            templateColumns={{
              base: "1fr",
              xl: "minmax(0, 1.35fr) minmax(280px, .9fr)",
            }}
            gap={4}
          >
            <AnalyticsChartCard
              title="Retailer registrations"
              subtitle="New retailer accounts grouped across the selected time range."
              accentColor={colors.primary}
              accentTint={colors.mintTint}
            >
              <LineChart
                data={analytics.registrationTrend}
                color={colors.primary}
              />
            </AnalyticsChartCard>
            <AnalyticsChartCard
              title="Subscription plan mix"
              subtitle="Current retailer distribution across plans."
              accentColor={colors.violetAccent}
              accentTint={colors.violetTint}
            >
              <DonutChart
                data={analytics.planDistribution}
                centerLabel="Retailers"
                centerValue={analytics.retailers.length}
              />
            </AnalyticsChartCard>
          </Grid>

          <RetailerInsightGrid
            filteredRetailers={analytics.filteredRetailers}
            recentRegistrations={analytics.recentRegistrations}
            expiringSoon={analytics.expiringSoon}
            activeRetailers={analytics.activeRetailers}
            inactiveRetailers={analytics.inactiveRetailers}
            mostUsedRetailers={analytics.mostUsedRetailers}
          />

          <AnalyticsChartCard
            title="Retailer account health"
            subtitle={`Current account status for ${analytics.planFilter === "all" ? "all plans" : analytics.planFilter}.`}
            accentColor={colors.secondary}
            accentTint={colors.infoBg}
          >
            <BarChart data={analytics.accountHealth} color={colors.secondary} />
          </AnalyticsChartCard>
          <Text variant="small" color={colors.textSecondary}>
            <Icon as={FaChartLine} verticalAlign="middle" mr={1} />
            Registration history comes from retailer registration dates; user
            and branch totals come from current retailer records.
          </Text>
        </VStack>
      )}
    </Box>
  );
};

export default RetailerAnalytics;
