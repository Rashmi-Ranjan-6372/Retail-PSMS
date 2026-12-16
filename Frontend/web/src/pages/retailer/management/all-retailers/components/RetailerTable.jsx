import { memo, useMemo, useState } from "react";
import { Flex, useToast } from "@chakra-ui/react";
import { DataTable, Pagination, TableLoader, Text } from "../../../../../components/common";
import { colors } from "../../../../../styles/common/colors";
import createRetailerColumns from "./retailerTableColumns";

const ROWS_PER_PAGE = 10;

const RetailerTable = ({
  retailers = [],
  loading = false,
  onView,
  onOpenModal,
}) => {
  const toast = useToast();
  const [pagination, setPagination] = useState({ retailers, page: 1 });
  const page = pagination.retailers === retailers ? pagination.page : 1;
  const [sort, setSort] = useState({ accessor: "name", direction: "asc" });

  const sortedRetailers = useMemo(
    () =>
      [...retailers].sort((left, right) => {
        const leftValue = left[sort.accessor];
        const rightValue = right[sort.accessor];
        let result;
        if (sort.accessor === "is_active") {
          result = Number(Boolean(leftValue)) - Number(Boolean(rightValue));
        } else if (
          typeof leftValue === "number" &&
          typeof rightValue === "number"
        ) {
          result = leftValue - rightValue;
        } else {
          result = String(leftValue ?? "").localeCompare(
            String(rightValue ?? ""),
            undefined,
            { numeric: true, sensitivity: "base" },
          );
        }
        return sort.direction === "asc" ? result : -result;
      }),
    [retailers, sort],
  );

  const handleSort = (accessor) => {
    setPagination({ retailers, page: 1 });
    setSort((current) => ({
      accessor,
      direction:
        current.accessor === accessor && current.direction === "asc"
          ? "desc"
          : "asc",
    }));
  };

  const currentRetailers = useMemo(() => {
    const startIndex = (page - 1) * ROWS_PER_PAGE;
    return sortedRetailers.slice(startIndex, startIndex + ROWS_PER_PAGE);
  }, [sortedRetailers, page]);

  const copyEmail = async (email) => {
    try {
      await navigator.clipboard.writeText(email);
      toast({
        position: "top-right",
        title: "Email copied",
        status: "success",
        duration: 1800,
        isClosable: true,
      });
    } catch {
      toast({
        position: "top-right",
        title: "Could not copy email",
        description: "Please select and copy the address manually.",
        status: "error",
        duration: 2500,
        isClosable: true,
      });
    }
  };

  const columns = createRetailerColumns({
    sort,
    onSort: handleSort,
    onCopyEmail: copyEmail,
    onView,
    onEdit: (row) => onOpenModal("edit", row),
    onDeactivate: (row) => onOpenModal("deactivate", row),
    onReactivate: (row) => onOpenModal("reactivate", row),
  });

  if (loading) return <TableLoader rows={6} />;

  return (
    <>
      <DataTable
        columns={columns}
        data={currentRetailers}
        emptyMessage="No retailers found."
      />
      {retailers.length > 0 && (
        <Flex
          justify="space-between"
          align="center"
          direction={{ base: "column", sm: "row" }}
          gap={3}
          mt={4}
          pt={4}
          borderTop="1px solid"
          borderColor={colors.borderLight}
        >
          <Text variant="muted" textAlign={{ base: "center", sm: "left" }}>
            Showing {(page - 1) * ROWS_PER_PAGE + 1}–
            {Math.min(page * ROWS_PER_PAGE, retailers.length)} of {retailers.length} retailers
          </Text>
          <Pagination
            page={page}
            totalPages={Math.max(1, Math.ceil(retailers.length / ROWS_PER_PAGE))}
            onPageChange={(nextPage) => setPagination({ retailers, page: nextPage })}
          />
        </Flex>
      )}
    </>
  );
};

export default memo(RetailerTable);
