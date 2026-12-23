import { memo, useMemo, useState } from "react";
import { useToast } from "@chakra-ui/react";
import { DataTable, Pagination, TableLoader } from "../../../../../components/common";
import createRetailerColumns from "./retailerTableColumns";
import { compareText } from "../../../../../utils/sorting";


const RetailerTable = ({
  retailers = [],
  loading = false,
  onView,
  onOpenModal,
}) => {
  const toast = useToast();
  const [size, setSize] = useState(10);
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
          result = compareText(leftValue ?? "", rightValue ?? "");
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
    const startIndex = (page - 1) * size;
    return sortedRetailers.slice(startIndex, startIndex + size);
  }, [sortedRetailers, page, size]);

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
      <DataTable paged
        columns={columns}
        data={currentRetailers}
        emptyMessage="No retailers found."
      />
      <Pagination page={page} count={retailers.length} pageSize={size}
        onChange={(next, limit) => {
          setSize(limit);
          setPagination({ retailers, page: next });
        }} />
    </>
  );
};

export default memo(RetailerTable);
