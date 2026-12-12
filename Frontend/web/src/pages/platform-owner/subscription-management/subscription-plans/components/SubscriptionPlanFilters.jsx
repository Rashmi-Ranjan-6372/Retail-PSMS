import { Badge, Box, Flex } from "@chakra-ui/react";
import { FaFilter, FaPlus, FaRedo } from "react-icons/fa";
import {
  AccentButton,
  FormCard,
  OutlineButton,
  SearchFilter,
  StatusFilter,
  Text,
} from "../../../../../components/common";
import { colors, shadows } from "../../../../../styles/common/colors";
import { radius, spacing } from "../../../../../styles/common/spacing";

const planTypeOptions = [
  { value: "", label: "All Plan Types" },
  { value: "trial", label: "Trial" },
  { value: "starter", label: "Starter" },
  { value: "professional", label: "Professional" },
  { value: "enterprise", label: "Enterprise" },
];

const planStatusOptions = [
  { value: "", label: "All Statuses" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const SubscriptionPlanFilters = ({ filters, onFilterChange, onReset, onCreate }) => {
  const activeFilterCount = [
    Boolean(filters.search.trim()),
    Boolean(filters.planType),
    Boolean(filters.status),
  ].filter(Boolean).length;

  return (
    <FormCard
      sx={{
        p: { base: spacing.md, sm: spacing.lg },
        mb: spacing.xl,
        bg: `linear-gradient(145deg, ${colors.glassStrong}, ${colors.glass})`,
        borderColor: colors.glassBorderStrong,
        boxShadow: shadows.glass,
        overflow: "hidden",
      }}
    >
      <Flex
        align={{ base: "flex-start", sm: "center" }}
        justify="space-between"
        gap={spacing.md}
        mb={spacing.md}
        direction={{ base: "column", sm: "row" }}
      >
        <Flex align="center" gap={spacing.md} minW="0">
          <Flex
            align="center"
            justify="center"
            flexShrink={0}
            boxSize="42px"
            borderRadius={radius.lg}
            bg={colors.primaryBg}
            color={colors.primaryDark}
            boxShadow="inset 0 1px 0 rgba(255,255,255,.9)"
          >
            <FaFilter />
          </Flex>
          <Flex align="center" gap={spacing.sm} wrap="wrap">
            <Text fontSize="md" fontWeight="700" color={colors.textPrimary}>
              Search &amp; Filters
            </Text>
            {activeFilterCount > 0 && (
              <Badge
                borderRadius="full"
                px={2}
                py={0.5}
                bg={colors.primaryBg}
                color={colors.primaryDark}
                textTransform="none"
                fontSize="xs"
              >
                {activeFilterCount} active
              </Badge>
            )}
          </Flex>
        </Flex>
        <OutlineButton
          size="sm"
          sx={{ width: "auto", h: "38px", px: spacing.md, fontSize: "sm" }}
          leftIcon={<FaRedo />}
          onClick={onReset}
        >
          Reset Filters
        </OutlineButton>
      </Flex>

      <Box
        h="1px"
        mb={spacing.md}
        bg={`linear-gradient(90deg, ${colors.primary}35, ${colors.glassBorder}, transparent)`}
      />

      <Flex
        direction={{ base: "column", md: "row" }}
        gap={spacing.md}
        align="stretch"
        wrap="wrap"
      >
        <Box flex={{ base: "auto", md: "1 1 12rem" }} minW="0">
          <SearchFilter
            label="Search plans"
            value={filters.search}
            onChange={(event) => onFilterChange({ search: event.target.value })}
            placeholder="Search plans by name..."
            aria-label="Search plans by name"
          />
        </Box>
        <Box w={{ base: "100%", md: "180px", xl: "220px" }} flexShrink={0}>
          <StatusFilter
            label="Plan type"
            value={filters.planType}
            onChange={(event) => onFilterChange({ planType: event.target.value })}
            aria-label="Filter by plan type"
            options={planTypeOptions}
          />
        </Box>
        <Box w={{ base: "100%", md: "150px", xl: "180px" }} flexShrink={0}>
          <StatusFilter
            label="Plan status"
            value={filters.status}
            onChange={(event) => onFilterChange({ status: event.target.value })}
            aria-label="Filter by plan status"
            options={planStatusOptions}
          />
        </Box>
        <AccentButton
          leftIcon={<FaPlus />}
          onClick={onCreate}
          sx={{ width: { base: "100%", md: "auto" } }}
        >
          Create Plan
        </AccentButton>
      </Flex>
    </FormCard>
  );
};

export default SubscriptionPlanFilters;
