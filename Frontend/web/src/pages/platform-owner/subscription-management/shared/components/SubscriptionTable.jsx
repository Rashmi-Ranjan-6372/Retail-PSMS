import { Box, Table } from "@chakra-ui/react";
import {
  table,
  tableCell,
  tableContainer,
  tableHeader,
  tableRow,
} from "../../../../../styles/components/table";

const SubscriptionTable = ({ children }) => (
  <Box sx={tableContainer}>
    <Table
      sx={{
        ...table,
        "& th": tableHeader,
        "& td": tableCell,
        "& tbody tr": tableRow,
      }}
    >
      {children}
    </Table>
  </Box>
);

export default SubscriptionTable;
