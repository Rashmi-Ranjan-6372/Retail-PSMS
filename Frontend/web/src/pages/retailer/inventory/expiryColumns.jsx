import { Box, Text } from "@chakra-ui/react";
import { colors } from "../../../styles/common/colors";
import { money } from "../../shared/reports/metrics";

export const formatDate = value => new Date(value).toLocaleDateString("en-GB", {
  day: "2-digit", month: "short", year: "numeric",
});

export function detail(main, secondary) {
  return <Box minW={0}>
    <Text fontWeight="semibold" color={colors.textPrimary}>{main}</Text>
    <Text mt={1} fontSize="xs" color={colors.textLight}>{secondary}</Text>
  </Box>;
}

// Keep full details in print and CSV while grouping related values on screen.
export const damageColumns = [
  { accessor: "date", Header: "Recorded", Cell: row => detail(formatDate(row.date), row.recorded_by) },
  { accessor: "product_name", Header: "Product / Batch", Cell: row => detail(row.product_name, "Batch " + row.batch_no) },
  { accessor: "branch_name", Header: "Branch / Supplier", Cell: row => detail(row.branch_name, row.supplier_name || "No supplier linked") },
  { accessor: "quantity", Header: "Units", align: "right" },
  { accessor: "total_loss", Header: "Loss", align: "right", Cell: row => money(row.total_loss) },
  { accessor: "remarks", Header: "Remarks", Cell: row => row.remarks || "—" },
];
