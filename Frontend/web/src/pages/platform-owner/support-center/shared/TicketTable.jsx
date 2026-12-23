import { DataTable } from "../../../../components/common";

export default function TicketTable({ columns, rows }) {
  return <DataTable columns={columns} data={rows} emptyMessage="No records available" />;
}
