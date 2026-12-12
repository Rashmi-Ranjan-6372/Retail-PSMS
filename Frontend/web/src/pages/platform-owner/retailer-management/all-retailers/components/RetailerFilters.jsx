import { Flex, Box } from "@chakra-ui/react";
import { FaPlus } from "react-icons/fa";
import { SearchFilter, StatusFilter, AccentButton, FilterSection } from "../../../../../components/common";
import { spacing } from "../../../../../styles/common/spacing";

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
    <FilterSection activeFilterCount={activeFilterCount} onReset={onReset} mb={spacing.xl}>
      <Flex
        direction={{ base: "column", md: "row" }}
        gap={spacing.md}
        align="stretch"
        wrap="wrap"
      >
        <Box flex={{ base: "auto", md: "1 1 14rem" }} minW="0">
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
    </FilterSection>
  );
};

export default RetailerFilters;
