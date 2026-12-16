import { useMemo, useState } from "react";
import { Box, Button, Flex, HStack, Icon, Text as ChakraText, VStack } from "@chakra-ui/react";
import { FaSort, FaSortDown, FaSortUp } from "react-icons/fa";
import { DataTable, InsightCard, StatusBadge, Text } from "../../../../../components/common";
import { colors } from "../../../../../styles/common/colors";
import { sortableTableHeaderButton, sortableTableHeaderIcon, sortableTableHeaderIconActive, sortableTableHeaderIconInactive } from "../../../../../styles/components/table";

const branchColumns = [
  {
    Header: "Branch",
    accessor: "name",
    width: "20%",
    Cell: (row) => <Text fontWeight="700">{row.name || "—"}</Text>,
  },
  { Header: "Code", accessor: "code", width: "12%" },
  {
    Header: "Status",
    accessor: "is_active",
    align: "center",
    width: "12%",
    Cell: (row) => (
      <StatusBadge
        status={row.deleted_at ? "inactive" : row.is_active ? "active" : "warning"}
      >
        {row.deleted_at ? "Deleted" : row.is_active ? "Active" : "Inactive"}
      </StatusBadge>
    ),
  },
  {
    Header: "Users",
    accessor: "userCount",
    align: "center",
    width: "9%",
    Cell: (row) => <Text>{row.userCount ?? "—"}</Text>,
  },
  { Header: "Products in stock", accessor: "productCount", align: "center", width: "15%" },
  { Header: "Available units", accessor: "stockCount", align: "center", width: "15%" },
  {
    Header: "Contact",
    accessor: "phone",
    width: "17%",
    Cell: (row) => (
      <VStack align="start" spacing={0}>
        <ChakraText>{row.phone || "—"}</ChakraText>
        <Text variant="small" color={colors.textSecondary}>{row.email || ""}</Text>
      </VStack>
    ),
  },
];

const RetailerBranchesStockTable = ({ branches = [], usersAvailable, onRefresh, loading }) => {
  const [sort, setSort] = useState({ accessor: "name", direction: "asc" });

  const sortedBranches = useMemo(
    () =>
      [...branches].sort((left, right) => {
        const leftValue = left[sort.accessor];
        const rightValue = right[sort.accessor];
        const result =
          typeof leftValue === "number" && typeof rightValue === "number"
            ? leftValue - rightValue
            : String(leftValue ?? "").localeCompare(
                String(rightValue ?? ""),
                undefined,
                { numeric: true, sensitivity: "base" },
              );
        return sort.direction === "asc" ? result : -result;
      }),
    [branches, sort],
  );

  const columns = branchColumns.map(({ Header, accessor, Cell, align, width }) => {
    const active = sort.accessor === accessor;
    const SortIcon = active
      ? sort.direction === "asc" ? FaSortUp : FaSortDown
      : FaSort;
    const nextDirection = active && sort.direction === "asc" ? "descending" : "ascending";

    return {
      Header: (
        <Button
          variant="unstyled"
          sx={{ ...sortableTableHeaderButton, width: "100%", justifyContent: align === "center" ? "center" : "flex-start" }}
          aria-label={`Sort ${Header} ${nextDirection}`}
          onClick={() => setSort((current) => ({
            accessor,
            direction: current.accessor === accessor && current.direction === "asc" ? "desc" : "asc",
          }))}
        >
          <HStack spacing={2}>
            <span>{Header}</span>
            <Icon as={SortIcon} aria-hidden="true" sx={{ ...sortableTableHeaderIcon, ...(active ? sortableTableHeaderIconActive : sortableTableHeaderIconInactive) }} />
          </HStack>
        </Button>
      ),
      accessor,
      Cell,
      align,
      width,
      ariaSort: active ? (sort.direction === "asc" ? "ascending" : "descending") : "none",
    };
  });

  return (
    <InsightCard
      accentColor={colors.primary}
      accentTint={colors.mintTint}
      sx={{ p: 0, overflow: "hidden" }}
    >
      <Flex px={{ base: 4, md: 6 }} py={4} justify="space-between" align="center" wrap="wrap" gap={2}>
        <Box>
          <ChakraText fontSize="lg" fontWeight="800" color={colors.textPrimary}>Branches & stock</ChakraText>
          <Text variant="small" color={colors.textSecondary}>Inventory totals are calculated from available stock batches.</Text>
        </Box>
        <Button size="sm" variant="outline" colorScheme="teal" onClick={onRefresh} isLoading={loading}>Refresh</Button>
      </Flex>
      <DataTable columns={columns} data={sortedBranches} emptyMessage="No branches are registered for this retailer." />
      {!usersAvailable && (
        <Text px={5} py={3} variant="small" color={colors.textSecondary}>
          Per-branch user totals are unavailable for this account; the retailer-wide user count is shown above.
        </Text>
      )}
    </InsightCard>
  );
};

export default RetailerBranchesStockTable;
