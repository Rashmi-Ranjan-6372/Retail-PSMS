import { alignment, groupColumns, tableDate } from "./presentation";
import { colors } from "../../../styles/common/colors";
import EmptyState from "../emptyState/EmptyState";
import ColumnSettings from "./ColumnSettings";
import { usePreference } from "../workspace/preferences";
import Pagination from "./Pagination";
import { Fragment, useMemo, useState } from "react";
import { Button, Flex, Icon, Table, Thead, Tbody, Tr, Th, Td, Box } from "@chakra-ui/react";
import { FaSort, FaSortDown, FaSortUp } from "react-icons/fa";

import {
  tableContainer,
  responsiveTableContainer,
  table,
  tableHeader,
  tableRow,
  tableCell,
  tableEmpty,
  sortableTableHeaderButton,
  sortableTableHeaderIcon,
  sortableTableHeaderIconActive,
  sortableTableHeaderIconInactive,
} from "../../../styles/components/table";

const DataTable = ({
  columns = [],
  tools,
  page = 1,
  paged = false,
  responsive = true,
  containerName,
  pageSize,
  onSortChange,
  serverSort,
  data = [],
  emptyAction,
  emptyMessage = "No records found",
}) => {
  const [sort, setSort] = useState({ accessor: null, direction: "asc" });
  const keys = columns.map(column => column.accessor);
  const [settings, save, failed] = usePreference("columns:" + location.pathname + JSON.stringify(keys), {});
  const ordered = settings.order
    ? [...columns].sort((a, b) => settings.order.indexOf(a.accessor) - settings.order.indexOf(b.accessor))
    : columns;
  function columnWidth(column, secondary) {
    const width = settings.widths?.[column.accessor] ?? settings.widths?.[secondary?.accessor];
    if (!width) return { width: column.width };
    const size = width + "px";
    return { width: size, minW: size, maxW: size, whiteSpace: "normal", overflowWrap: "anywhere" };
  }
  const visible = ordered.filter(column => !settings.hidden?.includes(column.accessor));
  const groups = groupColumns(visible);
  const sortableColumns = columns.filter((column) => column.sortable !== false && typeof column.Header === "string");
  const sortedData = useMemo(() => {
    if (serverSort || !sort.accessor) return data;
    const column = columns.find((item) => item.accessor === sort.accessor);
    const getValue = column?.sortValue || ((row) => row?.[sort.accessor]);
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
    return [...data].sort((left, right) => {
      const a = getValue(left);
      const b = getValue(right);
      if (a == null && b == null) return 0;
      if (a == null) return 1;
      if (b == null) return -1;
      const aDate = typeof a === "string" ? Date.parse(a) : NaN;
      const bDate = typeof b === "string" ? Date.parse(b) : NaN;
      let comparison;
      if (Number.isFinite(aDate) && Number.isFinite(bDate)) comparison = aDate - bDate;
      else if (typeof a === "number" && typeof b === "number") comparison = a - b;
      else if (typeof a === "boolean" && typeof b === "boolean") comparison = Number(a) - Number(b);
      else comparison = collator.compare(String(a), String(b));
      return sort.direction === "asc" ? comparison : -comparison;
    });
  }, [columns, data, sort, serverSort]);

  const [localPage, setLocalPage] = useState(1);
  const [localSize, setLocalSize] = useState(10);
  const size = pageSize ?? localSize;
  const pages = Math.max(1, Math.ceil(data.length / size));
  const current = Math.min(pageSize ? page : localPage, pages);
  const visibleRows = paged ? sortedData : sortedData.slice((current - 1) * size, current * size);
  const toggleSort = (accessor) => {
    setLocalPage(1);
    const direction = sort.accessor === accessor && sort.direction === "asc" ? "desc" : "asc";
    onSortChange?.({ accessor, direction });
    setSort({ accessor, direction });
  };

  function renderHeader(column) {
    return sortableColumns.includes(column) ? (
      <Button
        variant="unstyled"
        aria-pressed={sort.accessor === column.accessor}
        sx={sortableTableHeaderButton}
        aria-label={`Sort ${column.Header}${sort.accessor === column.accessor ? `, currently ${sort.direction === "asc" ? "ascending" : "descending"}` : ""}`}
        onClick={() => toggleSort(column.accessor)}
      >
        {column.Header}
        <Icon
          as={sort.accessor !== column.accessor ? FaSort : sort.direction === "asc" ? FaSortUp : FaSortDown}
          sx={{
            ...sortableTableHeaderIcon,
            ...(sort.accessor === column.accessor ? sortableTableHeaderIconActive : sortableTableHeaderIconInactive),
          }}
          aria-hidden="true"
        />
      </Button>
    ) : column.Header;
  }

  function renderCell(column, row) {
    if (column.Cell) return column.Cell(row);
    const value = row[column.accessor];
    return /(^|_)date$/.test(column.accessor) ? tableDate(value) : value;
  }

  return (
    <>
    {(tools || columns.length > 1) && (
      <Flex justify="end" gap={2} wrap="wrap" mb={2}>
        {tools}
        {columns.length > 1 && <ColumnSettings columns={ordered} settings={settings} save={save} failed={failed} />}
      </Flex>
    )}
    <Box sx={responsive ? responsiveTableContainer(groups.length, containerName) : tableContainer}>
      <Table sx={table}>
        <Thead>
          <Tr>
            {groups.map((group) => {
              const [column] = group;
              return (
                <Th
                  key={column.accessor}
                  sx={tableHeader}
                  textAlign={alignment(column)}
                  {...columnWidth(column, group[1])}
                  aria-sort={column.ariaSort ?? (group.some(field => sort.accessor === field.accessor) ? (sort.direction === "asc" ? "ascending" : "descending") : "none")}
                >
                  {group.map((field, index) => (
                    <Fragment key={field.accessor}>
                      {index > 0 && " / "}
                      {renderHeader(field)}
                    </Fragment>
                  ))}
                </Th>
              );
            })}
          </Tr>
        </Thead>

        <Tbody>
          {data.length > 0 ? (
            visibleRows.map((row, index) => (
              <Tr key={index} sx={tableRow}>
                {groups.map(([column, secondary]) => (
                  <Td
                    key={column.accessor}
                    data-column={column.accessor}
                    data-label={typeof column.Header === "string" ? [column.Header, secondary?.Header].filter(Boolean).join(" / ") : undefined}
                    sx={tableCell}
                    textAlign={alignment(column)}
                    {...columnWidth(column, secondary)}
                  >
                    {secondary ? (
                      <Box minW={0} overflowWrap="anywhere">
                        <Box fontWeight="semibold" color={colors.textPrimary}>{renderCell(column, row)}</Box>
                        <Box mt={1} fontSize="xs" color={colors.textLight}>
                          {secondary.accessor === "batch_no" && "Batch "}
                          {renderCell(secondary, row)}
                        </Box>
                      </Box>
                    ) : renderCell(column, row)}
                  </Td>
                ))}
              </Tr>
            ))
          ) : (
            <Tr>
              <Td colSpan={groups.length} sx={tableEmpty}>
                <EmptyState compact title={emptyMessage} action={emptyAction} />
              </Td>
            </Tr>
          )}
        </Tbody>
      </Table>
    </Box>
    {!paged && !pageSize && (
      <Pagination page={current} count={data.length} pageSize={size}
        onChange={(next, limit) => { setLocalPage(next); setLocalSize(limit); }} />
    )}
    </>
  );
};

export default DataTable;
