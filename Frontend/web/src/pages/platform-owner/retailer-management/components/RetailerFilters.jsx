import { Flex, Box, Badge } from "@chakra-ui/react";
import { FaFilter, FaPlus, FaRedo } from "react-icons/fa";

import {
  SearchFilter,
  StatusFilter,
  AccentButton,
  OutlineButton,
  FormCard,
  Text,
} from "../../../../components/common";

import { colors, shadows } from "../../../../styles/common/colors";
import { spacing, radius } from "../../../../styles/common/spacing";

const retailerStatusOptions = [
  { value: "", label: "All Retailers" },
  { value: "true", label: "Active" },
  { value: "false", label: "Inactive" },
];

const RetailerFilters = ({ filters, onFilterChange, onReset, onCreate }) => {
  const activeFilterCount = [
    Boolean(filters.search?.trim()),
    (filters.is_active ?? "") !== "",
    Boolean(filters.plan_id),
    Boolean(filters.subscription_status),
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

          <Box minW="0">
            <Flex align="center" gap={spacing.sm} wrap="wrap">
              <Text fontSize="md" fontWeight="700" color={colors.textPrimary}>
                Search & Filters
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
          </Box>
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
        <Box flex="1" minW="0">
          <SearchFilter
            label="Search retailers"
            value={filters.search || ""}
            onChange={(event) => onFilterChange({ search: event.target.value })}
            placeholder="Search by retailer, owner, email or mobile..."
          />
        </Box>

        <Box w={{ base: "100%", md: "240px" }} flexShrink={0}>
          <StatusFilter
            value={filters.is_active ?? ""}
            onChange={(event) =>
              onFilterChange({
                is_active: event.target.value,
              })
            }
            options={retailerStatusOptions}
          />
        </Box>

        <AccentButton
          leftIcon={<FaPlus />}
          onClick={onCreate}
          sx={{ width: { base: "100%", md: "auto" } }}
        >
          Create Retailer
        </AccentButton>
      </Flex>
    </FormCard>
  );
};

export default RetailerFilters;
