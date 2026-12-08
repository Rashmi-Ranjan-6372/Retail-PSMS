import { useEffect, useMemo, useState } from "react";
import { HStack, Button, Text } from "@chakra-ui/react";

import {
  DataTable,
  Pagination,
  StatusBadge,
} from "../../../../components/common";

const ROWS_PER_PAGE = 10;

const getSubscriptionBadge = (status) => {
  const normalized = String(status || "").toLowerCase();

  if (normalized === "active") return "active";
  if (normalized === "expired") return "warning";
  if (normalized === "cancelled") return "error";
  if (normalized === "pending") return "info";

  return "info";
};

const RetailerTable = ({
  retailers = [],
  loading = false,
  onView,
  onEdit,
  onDeactivate,
  onReactivate,
}) => {
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(retailers.length / ROWS_PER_PAGE));

  useEffect(() => {
    setPage(1);
  }, [retailers]);

  const currentRetailers = useMemo(() => {
    const startIndex = (page - 1) * ROWS_PER_PAGE;
    return retailers.slice(startIndex, startIndex + ROWS_PER_PAGE);
  }, [retailers, page]);

  const columns = [
    {
      Header: "Retailer",
      accessor: "name",
      Cell: (row) => (
        <Text fontWeight="600" color="#16324F">
          {row.name || "—"}
        </Text>
      ),
    },
    {
      Header: "Owner",
      accessor: "owner_name",
      Cell: (row) => row.owner_name || "—",
    },
    {
      Header: "Contact",
      accessor: "mobile",
      Cell: (row) => (
        <>
          <Text fontSize="sm">{row.mobile || "—"}</Text>
          <Text fontSize="xs" color="gray.500">
            {row.email || "—"}
          </Text>
        </>
      ),
    },
    {
      Header: "Subscription Plan",
      accessor: "plan_name",
      Cell: (row) => row.plan_name || "No Plan",
    },
    {
      Header: "Subscription",
      accessor: "subscription_status",
      Cell: (row) => (
        <StatusBadge status={getSubscriptionBadge(row.subscription_status)}>
          {row.subscription_status || "No Subscription"}
        </StatusBadge>
      ),
    },
    {
      Header: "Users",
      accessor: "current_users",
      Cell: (row) => (
        <Text fontWeight="500">
          {row.current_users ?? 0}
          {row.max_users > 0 ? ` / ${row.max_users}` : ""}
        </Text>
      ),
    },
    {
      Header: "Branches",
      accessor: "current_branches",
      Cell: (row) => (
        <Text fontWeight="500">
          {row.current_branches ?? 0}
          {row.max_branches > 0 ? ` / ${row.max_branches}` : ""}
        </Text>
      ),
    },
    {
      Header: "Status",
      accessor: "is_active",
      Cell: (row) => (
        <StatusBadge status={row.is_active ? "active" : "inactive"}>
          {row.is_active ? "Active" : "Inactive"}
        </StatusBadge>
      ),
    },
    {
      Header: "Actions",
      accessor: "actions",
      Cell: (row) => (
        <HStack spacing={2}>
          {onView && (
            <Button
              size="xs"
              variant="outline"
              colorScheme="teal"
              onClick={() => onView(row)}
            >
              View
            </Button>
          )}

          {onEdit && (
            <Button
              size="xs"
              variant="outline"
              colorScheme="blue"
              onClick={() => onEdit(row)}
            >
              Edit
            </Button>
          )}

          {row.is_active && onDeactivate && (
            <Button
              size="xs"
              variant="outline"
              colorScheme="orange"
              onClick={() => onDeactivate(row)}
            >
              Deactivate
            </Button>
          )}

          {!row.is_active && onReactivate && (
            <Button
              size="xs"
              variant="outline"
              colorScheme="green"
              onClick={() => onReactivate(row)}
            >
              Reactivate
            </Button>
          )}
        </HStack>
      ),
    },
  ];

  if (loading) {
    return (
      <Text textAlign="center" color="gray.500" py={8}>
        Loading retailers...
      </Text>
    );
  }

  return (
    <>
      <DataTable
        columns={columns}
        data={currentRetailers}
        emptyMessage="No retailers found."
      />

      {retailers.length > 0 && (
        <HStack justify="space-between" align="center" mt={4} flexWrap="wrap">
          <Text fontSize="sm" color="gray.500">
            Showing {(page - 1) * ROWS_PER_PAGE + 1}–
            {Math.min(page * ROWS_PER_PAGE, retailers.length)} of{" "}
            {retailers.length} retailers
          </Text>

          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </HStack>
      )}
    </>
  );
};

export default RetailerTable;
