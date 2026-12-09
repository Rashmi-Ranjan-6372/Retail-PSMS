import {
  Button,
  HStack,
  Icon,
  IconButton,
  Tooltip,
  VStack,
} from "@chakra-ui/react";
import { CopyIcon } from "@chakra-ui/icons";
import {
  FaEnvelope,
  FaPhoneAlt,
  FaSort,
  FaSortDown,
  FaSortUp,
} from "react-icons/fa";
import { StatusBadge, Text } from "../../../../components/common";
import { colors } from "../../../../styles/common/colors";
import RetailerActions from "./RetailerActions";

const sortableColumns = [
  { Header: "Retailer", accessor: "name" },
  { Header: "Owner", accessor: "owner_name" },
  { Header: "Contact", accessor: "mobile" },
  { Header: "Subscription Plan", accessor: "plan_name" },
  { Header: "Subscription", accessor: "subscription_status" },
  { Header: "Users", accessor: "current_users" },
  { Header: "Branches", accessor: "current_branches" },
  { Header: "Status", accessor: "is_active" },
];

const getSubscriptionBadge = (status) => {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "active") return "active";
  if (normalized === "expired") return "warning";
  if (normalized === "cancelled") return "error";
  if (normalized === "pending") return "info";
  return "info";
};

const createRetailerColumns = ({
  sort,
  onSort,
  onCopyEmail,
  onView,
  onEdit,
  onDeactivate,
  onReactivate,
}) => {
  const columns = sortableColumns.map(({ Header, accessor }) => {
    const isActive = sort.accessor === accessor;
    const nextDirection =
      isActive && sort.direction === "asc" ? "descending" : "ascending";
    const SortIcon = isActive
      ? sort.direction === "asc" ? FaSortUp : FaSortDown
      : FaSort;

    return {
      Header: (
        <Button
          variant="unstyled"
          display="inline-flex"
          alignItems="center"
          height="auto"
          minW="0"
          p={0}
          textTransform="inherit"
          fontSize="inherit"
          fontWeight="inherit"
          color="inherit"
          _hover={{ color: colors.primary }}
          aria-label={`Sort ${Header} ${nextDirection}`}
          onClick={() => onSort(accessor)}
        >
          <HStack spacing={2}>
            <span>{Header}</span>
            <Icon
              as={SortIcon}
              aria-hidden="true"
              color={isActive ? colors.primary : colors.textMuted}
              boxSize={3}
            />
          </HStack>
        </Button>
      ),
      accessor,
      ariaSort: isActive
        ? sort.direction === "asc" ? "ascending" : "descending"
        : "none",
    };
  });

  const cellRenderers = {
    name: (row) => (
      <Text fontWeight="700" color={colors.textPrimary}>{row.name || "—"}</Text>
    ),
    owner_name: (row) => <Text>{row.owner_name || "—"}</Text>,
    mobile: (row) => (
      <VStack align="stretch" spacing={1} minW="0">
        <HStack spacing={2} minW="0" align="center">
          <Icon as={FaPhoneAlt} boxSize="12px" color={colors.primary} aria-hidden="true" flexShrink={0} />
          <Text fontSize="md" fontWeight="700" color={colors.textPrimary}>{row.mobile || "—"}</Text>
        </HStack>
        {row.email ? (
          <HStack spacing={2} minW="0" align="center">
            <Icon as={FaEnvelope} boxSize="12px" color={colors.primary} aria-hidden="true" flexShrink={0} />
            <Text variant="small" fontWeight="600" color={colors.primaryDark} wordBreak="break-word">{row.email}</Text>
            <Tooltip label="Copy email" hasArrow>
              <IconButton
                icon={<CopyIcon />}
                aria-label={`Copy ${row.email}`}
                variant="ghost"
                size="xs"
                color={colors.primary}
                flexShrink={0}
                onClick={() => onCopyEmail(row.email)}
              />
            </Tooltip>
          </HStack>
        ) : <Text variant="small" pl="20px">—</Text>}
      </VStack>
    ),
    plan_name: (row) => (
      <Text fontWeight="600" color={colors.primaryDark}>{row.plan_name || "No Plan"}</Text>
    ),
    subscription_status: (row) => (
      <StatusBadge status={getSubscriptionBadge(row.subscription_status)}>
        {row.subscription_status || "No Subscription"}
      </StatusBadge>
    ),
    current_users: (row) => (
      <Text>{row.current_users ?? 0}{row.max_users > 0 ? ` / ${row.max_users}` : ""}</Text>
    ),
    current_branches: (row) => (
      <Text>{row.current_branches ?? 0}{row.max_branches > 0 ? ` / ${row.max_branches}` : ""}</Text>
    ),
    is_active: (row) => (
      <StatusBadge status={row.is_active ? "active" : "inactive"}>
        {row.is_active ? "Active" : "Inactive"}
      </StatusBadge>
    ),
  };

  columns.forEach((column) => {
    if (cellRenderers[column.accessor]) column.Cell = cellRenderers[column.accessor];
  });

  columns.push({
    Header: "Actions",
    accessor: "actions",
    Cell: (row) => (
      <RetailerActions
        retailer={row}
        onView={onView}
        onEdit={onEdit}
        onDeactivate={onDeactivate}
        onReactivate={onReactivate}
      />
    ),
  });

  return columns;
};

export default createRetailerColumns;
