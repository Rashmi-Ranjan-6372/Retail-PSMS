import { Flex, HStack, Icon } from "@chakra-ui/react";
import { FaCalendarAlt } from "react-icons/fa";
import { InsightCard, SelectInput, Text } from "../../../../../components/common";
import { colors } from "../../../../../styles/common/colors";

const AnalyticsFilters = ({ period, onPeriodChange, planFilter, onPlanChange, plans }) => (
  <InsightCard
    accentColor={colors.roseAccent}
    accentTint={colors.roseTint}
    mb={6}
    sx={{ p: 0 }}
  >
    <Flex
      p={{ base: 4, md: 5 }}
      gap={4}
      align={{ base: "stretch", md: "center" }}
      justify="space-between"
      direction={{ base: "column", md: "row" }}
    >
      <HStack spacing={2} color={colors.textSecondary}>
        <Icon as={FaCalendarAlt} color={colors.roseAccent} />
        <Text fontWeight="700">Filter retailer analytics</Text>
      </HStack>
      <HStack spacing={3} wrap="wrap">
        <SelectInput
          label="Registration range"
          value={period}
          onChange={(event) => onPeriodChange(event.target.value)}
          sx={{ minW: { base: "100%", md: "190px" } }}
        >
          <option value="30">Last 30 days</option>
          <option value="90">Last 3 months</option>
          <option value="180">Last 6 months</option>
          <option value="365">Last 12 months</option>
        </SelectInput>
        <SelectInput
          label="Subscription plan"
          value={planFilter}
          onChange={(event) => onPlanChange(event.target.value)}
          sx={{ minW: { base: "100%", md: "220px" } }}
        >
          <option value="all">All subscription plans</option>
          {plans.map((plan) => (
            <option key={plan} value={plan}>{plan}</option>
          ))}
        </SelectInput>
      </HStack>
    </Flex>
  </InsightCard>
);

export default AnalyticsFilters;
