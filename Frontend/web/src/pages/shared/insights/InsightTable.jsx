import { Box, Grid, Text } from "@chakra-ui/react";
import { DataTable } from "../../../components/common";
import { display, heading } from "./format";

export default function InsightTable({ rows }) {
  const columns = Object.keys(rows[0] || {}).map(key => ({
    Header: heading(key), accessor: key,
    align: typeof rows[0][key] === "number" ? "right" : undefined,
    Cell: row => display(key, row[key]),
  }));
  if (!rows.length) return <Text>No matching records.</Text>;
  return <DataTable columns={columns} data={rows} />;
}

export function Heatmap({ rows }) {
  const max = Math.max(1, ...rows.flat());
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return <Box overflowX="auto">
    <Grid templateColumns="3rem repeat(24, minmax(2rem, 1fr))" gap={1} fontSize="xs" textAlign="center">
      <Text>Hour</Text>
      {rows[0].map((_, hour) => <Text key={hour}>{hour}</Text>)}
      {rows.map((hours, day) => [
        <Text key={days[day]} py={2}>{days[day]}</Text>,
        ...hours.map((count, hour) => (
          <Box key={day + "-" + hour} py={2} rounded="md"
            title={days[day] + " " + hour + ":00 · " + count + " invoices"}
            bg={count ? count / max > 0.6 ? "teal.700" : "teal.100" : "gray.100"}
            color={count / max > 0.6 ? "white" : "gray.800"}>{count}</Box>
        )),
      ])}
    </Grid>
  </Box>;
}
