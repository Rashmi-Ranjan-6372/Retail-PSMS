import { useState } from "react";
import Pagination from "../../../../../components/common/table/Pagination";
import { Box, Table, Tbody } from "@chakra-ui/react";
import {
  table,
  tableCell,
  tableContainer,
  tableHeader,
  tableRow,
} from "../../../../../styles/components/table";

const SubscriptionTable = ({ header, children: renderRows, rows }) => {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(page, pages);
  const visible = rows.slice((current - 1) * size, current * size);
  return (
    <>
      <Box sx={tableContainer}>
        <Table
          sx={{
            ...table,
            "& th": tableHeader,
            "& td": tableCell,
            "& tbody tr": tableRow,
          }}
        >
          {header}
          <Tbody>{renderRows(visible)}</Tbody>
        </Table>
      </Box>
      <Pagination page={current} count={rows.length} pageSize={size}
        onChange={(next, limit) => { setPage(next); setSize(limit); }} />
    </>
  );
};

export default SubscriptionTable;
