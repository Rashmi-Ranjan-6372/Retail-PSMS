import { useOutletContext } from "react-router-dom";
import { DataTable, Text } from "../../../components/common";
import { spacing } from "../../../styles/common/spacing";

const columns = [
  { Header: "Page visited", accessor: "name" },
  {
    Header: "Date and time",
    accessor: "time",
    Cell: (row) => new Date(row.time).toLocaleString(),
  },
];

export default function MyActivity() {
  const { activity } = useOutletContext();
  return (
    <>
      <Text variant="muted" mb={spacing.md}>
        Your last 50 page visits in this tab. Refreshing or signing out clears
        this list.
      </Text>
      <DataTable
        columns={columns}
        data={activity}
        emptyMessage="No records available"
      />
    </>
  );
}
