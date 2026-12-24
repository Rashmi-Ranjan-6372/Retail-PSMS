import { useMemo } from "react";
import { Badge, Box, Flex, Grid, HStack, VStack } from "@chakra-ui/react";
import {
  BarChart,
  DonutChart,
  InsightCard,
  Text,
} from "../../../../../components/common";
import { colors } from "../../../../../styles/common/colors";

const getSubscriptionStatus = (subscription) => {
  if (subscription.status === "paused") return "Paused";
  if (subscription.status === "suspended") return "Suspended";
  if (subscription.status === "expired" || subscription.is_expired) return "Expired";
  if (subscription.is_active || subscription.status === "active") return "Active";
  return "Other";
};

const SubscriptionDashboard = ({ subscriptions }) => {
  const statusCounts = useMemo(() => subscriptions.reduce((counts, subscription) => {
    const status = getSubscriptionStatus(subscription);
    counts[status] = (counts[status] || 0) + 1;
    return counts;
  }, {}), [subscriptions]);

  const planTypeCounts = useMemo(() => subscriptions.reduce((counts, subscription) => {
    const planType = subscription.plan_type || subscription.plan_name || "Other";
    counts[planType] = (counts[planType] || 0) + 1;
    return counts;
  }, {}), [subscriptions]);

  const expiringSoon = useMemo(() => {
    const today = new Date();
    const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());

    return subscriptions
      .map((subscription) => {
        if (!subscription.expiry_date) return null;
        const [year, month, day] = subscription.expiry_date.split("-").map(Number);
        const expiryUtc = Date.UTC(year, month - 1, day);
        const daysRemaining = Math.ceil((expiryUtc - todayUtc) / 86_400_000);
        return { ...subscription, daysRemaining };
      })
      .filter((subscription) =>
        subscription &&
        subscription.daysRemaining >= 0 &&
        subscription.daysRemaining <= 30 &&
        subscription.status === "active" &&
        !subscription.is_expired,
      )
      .sort((left, right) => left.daysRemaining - right.daysRemaining)
      .slice(0, 6);
  }, [subscriptions]);

  const statusChartData = [
    { label: "Active", value: statusCounts.Active || 0, color: colors.success },
    { label: "Expired", value: statusCounts.Expired || 0, color: colors.warning },
    { label: "Paused", value: statusCounts.Paused || 0, color: colors.info },
    { label: "Suspended", value: statusCounts.Suspended || 0, color: colors.danger },
    { label: "Other", value: statusCounts.Other || 0, color: colors.secondary },
  ];
  const planTypeChartData = Object.entries(planTypeCounts).map(([label, value]) => ({ label, value }));

  return (
    <Grid templateColumns={{ base: "1fr", xl: "repeat(2, minmax(0, 1fr))" }} gap={4} mb={6}>
        <InsightCard accentColor={colors.primary} accentTint={colors.mintTint} sx={{ p: { base: 4, md: 5 } }}>
          <Text fontSize="md" fontWeight="800" color={colors.textPrimary}>Subscription status</Text>
          <Text mt={1} mb={4} fontSize="sm" color={colors.textSecondary}>Current status breakdown for retailer subscriptions.</Text>
          <DonutChart data={statusChartData} centerLabel="Subscriptions" centerValue={subscriptions.length} />
        </InsightCard>
        <InsightCard accentColor={colors.violetAccent} accentTint={colors.violetTint} sx={{ p: { base: 4, md: 5 } }}>
          <Text fontSize="md" fontWeight="800" color={colors.textPrimary}>Subscriptions by plan</Text>
          <Text mt={1} mb={4} fontSize="sm" color={colors.textSecondary}>Number of retailer subscriptions using each plan type.</Text>
          <BarChart data={planTypeChartData} color={colors.violetAccent} />
        </InsightCard>
      <InsightCard
        accentColor={colors.warningDark}
        accentTint={colors.amberTint}
        sx={{ p: { base: 4, md: 5 }, gridColumn: { xl: "1 / -1" } }}
      >
        <Text fontSize="md" fontWeight="800" color={colors.textPrimary}>
          Expiring in the next 30 days
        </Text>
        <Text mt={1} mb={4} fontSize="sm" color={colors.textSecondary}>
          Active retailer subscriptions, ordered by their upcoming expiry date.
        </Text>
        {expiringSoon.length ? (
          <VStack align="stretch" spacing={0} divider={<Box h="1px" bg={colors.borderLight} />}>
            {expiringSoon.map((subscription) => (
              <Flex
                key={subscription.id}
                py={3}
                gap={3}
                align={{ base: "flex-start", sm: "center" }}
                justify="space-between"
                direction={{ base: "column", sm: "row" }}
              >
                <Box minW="0">
                  <Text fontWeight="700" color={colors.textPrimary} noOfLines={1}>
                    {subscription.retailer_name || "Retailer name unavailable"}
                  </Text>
                  <Text fontSize="sm" color={colors.textSecondary}>
                    {subscription.plan_name || "Subscription"} · Expires {subscription.expiry_date}
                  </Text>
                </Box>
                <HStack flexShrink={0}>
                  <Badge colorScheme={subscription.daysRemaining <= 7 ? "red" : "orange"}>
                    {subscription.daysRemaining === 0 ? "Expires today" : `${subscription.daysRemaining} days left`}
                  </Badge>
                </HStack>
              </Flex>
            ))}
          </VStack>
        ) : (
          <Text py={4} color={colors.textSecondary}>
            No active subscriptions are due to expire in the next 30 days.
          </Text>
        )}
      </InsightCard>
    </Grid>
  );
};

export default SubscriptionDashboard;
