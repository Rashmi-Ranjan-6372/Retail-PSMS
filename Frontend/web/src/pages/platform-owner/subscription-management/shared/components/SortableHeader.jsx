import { Button, Th } from "@chakra-ui/react";
import { FaSort, FaSortDown, FaSortUp } from "react-icons/fa";
import { sortableTableHeaderButton, sortableTableHeaderIcon, sortableTableHeaderIconActive, sortableTableHeaderIconInactive } from "../../../../../styles/components/table";

const SortableHeader = ({ label, sortKey, sort, onSort, ...headerProps }) => {
  const active = sort.key === sortKey;
  const Icon = active
    ? sort.direction === "asc"
      ? FaSortUp
      : FaSortDown
    : FaSort;

  return (
    <Th aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"} {...headerProps}>
      <Button
        variant="unstyled"
        sx={sortableTableHeaderButton}
        onClick={() => onSort(sortKey)}
        rightIcon={<Icon aria-hidden="true" sx={{ ...sortableTableHeaderIcon, ...(active ? sortableTableHeaderIconActive : sortableTableHeaderIconInactive) }} />}
        aria-label={`Sort by ${label}${active ? `, currently ${sort.direction === "asc" ? "ascending" : "descending"}` : ""}`}
      >
        {label}
      </Button>
    </Th>
  );
};

export default SortableHeader;
