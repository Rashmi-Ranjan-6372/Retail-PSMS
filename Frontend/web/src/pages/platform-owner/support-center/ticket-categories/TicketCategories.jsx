import { PanelLink } from "../../../../components/common";
import TicketTable from "../shared/TicketTable";
import { categoryRows, statuses } from "../shared/tickets";

const columns = [
  { Header: "Category", accessor: "name" },
  { Header: "Tickets", accessor: "total" },
  ...Object.entries(statuses).map(([accessor, Header]) => ({ Header, accessor })),
  { Header: "Actions", accessor: "actions", sortable: false, Cell: row =>
    <PanelLink to={`/support/tickets?category=${encodeURIComponent(row.name)}`}>View tickets</PanelLink> },
];

export default function TicketCategories({ rows }) {
  return <TicketTable columns={columns} rows={categoryRows(rows)} />;
}
