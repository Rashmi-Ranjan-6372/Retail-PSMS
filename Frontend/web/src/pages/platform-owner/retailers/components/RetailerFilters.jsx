import { Flex, Button, Box, Text } from "@chakra-ui/react";
import { FaFilter, FaRedo } from "react-icons/fa";

import { SearchFilter, StatusFilter } from "../../../../components/common";

const retailerStatusOptions = [
  { value: "", label: "All Retailers" },
  { value: "true", label: "Active" },
  { value: "false", label: "Inactive" },
];

const RetailerFilters = ({ filters, onFilterChange, onReset }) => {
  return (
    <Box
      background="white"
      border="1px solid"
      borderColor="gray.200"
      borderRadius="12px"
      padding={4}
      mb={5}
    >
      <Flex
        align={{ base: "stretch", md: "center" }}
        justify="space-between"
        gap={3}
        mb={3}
      >
        <Flex align="center" gap={2}>
          <FaFilter color="#0F766E" />
          <Text fontWeight="600" color="#16324F">
            Search & Filters
          </Text>
        </Flex>

        <Button
          size="sm"
          variant="ghost"
          color="#0F766E"
          leftIcon={<FaRedo />}
          onClick={onReset}
        >
          Reset Filters
        </Button>
      </Flex>

      <Flex direction={{ base: "column", md: "row" }} gap={3}>
        <Box flex="1">
          <SearchFilter
            value={filters.search}
            onChange={(event) =>
              onFilterChange({
                search: event.target.value,
              })
            }
            placeholder="Search by retailer, owner, email or mobile..."
          />
        </Box>

        <Box minW={{ base: "100%", md: "200px" }}>
          <StatusFilter
            value={filters.is_active}
            onChange={(event) =>
              onFilterChange({
                is_active: event.target.value,
              })
            }
            options={retailerStatusOptions}
          />
        </Box>
      </Flex>
    </Box>
  );
};

export default RetailerFilters;
