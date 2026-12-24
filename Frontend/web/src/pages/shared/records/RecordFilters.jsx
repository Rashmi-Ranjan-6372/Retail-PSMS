import { Flex, Box } from "@chakra-ui/react";
import { FaPlus } from "react-icons/fa";
import SearchFilter from "../../../components/common/filters/SearchFilter";
import StatusFilter from "../../../components/common/filters/StatusFilter";
import FilterSection from "../../../components/common/filters/FilterSection";
import AccentButton from "../../../components/common/buttons/AccentButton";
import { spacing } from "../../../styles/common/spacing";

const RecordFilters = ({
  title,
  createLabel,
  placeholder,
  filters,
  onFilterChange,
  onReset,
  onCreate,
  options,
  filterLabel,
  extraCount = 0,
}) => {
  const statusOptions = [
    { value: "", label: `All ${title}` },
    { value: "true", label: "Active" },
    { value: "false", label: "Inactive" },
  ];
  const activeFilterCount =
    [Boolean(filters.search?.trim()), (filters.is_active ?? "") !== ""].filter(
      Boolean,
    ).length + extraCount;

  return (
    <FilterSection
      activeFilterCount={activeFilterCount}
      onReset={onReset}
      mb={spacing.xl}
    >
      <Flex
        direction={{ base: "column", md: "row" }}
        gap={spacing.md}
        align="stretch"
        wrap="wrap"
      >
        <Box flex={{ base: "auto", md: "1 1 14rem" }} minW="0">
          <SearchFilter
            label={`Search ${title.toLowerCase()}`}
            value={filters.search || ""}
            onChange={(event) => onFilterChange({ search: event.target.value })}
            placeholder={placeholder}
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
            label={filterLabel}
            options={options ?? statusOptions}
          />
        </Box>

        {onCreate && (
          <AccentButton
            leftIcon={<FaPlus />}
            onClick={onCreate}
            sx={{ width: { base: "100%", md: "auto" } }}
          >
            {createLabel}
          </AccentButton>
        )}
      </Flex>
    </FilterSection>
  );
};

export default RecordFilters;
