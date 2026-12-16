import { useEffect, useState } from "react";
import { Button } from "@chakra-ui/react";
import { StatusBadge } from "../../../../components/common";
import { category, dateTime, priorities, statuses, tones } from "../shared/tickets";
import TicketTable from "../shared/TicketTable";
import RetailerContact from "../../../retailer/support/RetailerContact";
import { indexContacts } from "../shared/contacts";
import { loadSource } from "../../platform-reports/shared/loadReport";
import TicketDetails from "./TicketDetails";

export default function AllSupportTickets({ initialTicket, rows, refresh, refreshed, filterKey }) {
  const [selected, setSelected] = useState(initialTicket ?? null);
  const [contacts, setContacts] = useState();
  useEffect(() => {
    const controller = new AbortController();
    loadSource("retailers", controller.signal).then(retailers => {
      if (!controller.signal.aborted) setContacts(indexContacts(retailers));
    }).catch(() => {
      if (!controller.signal.aborted) setContacts(null);
    });
    return () => controller.abort();
  }, [refreshed]);

  const columns = [
    { Header: "Subject", accessor: "subject", Cell: row => (
      <Button variant="link" colorScheme="teal" textAlign="left" whiteSpace="normal" overflowWrap="anywhere"
        size="sm" onClick={() => setSelected(row.id)}>{row.subject}</Button>
    ) },
    { Header: "Retailer contact", accessor: "retailer_name",
      Cell: row => <RetailerContact ticket={row} contacts={contacts} /> },
    { Header: "Category", accessor: "category_name", Cell: category },
    { Header: "Priority", accessor: "priority", sortValue: row => Object.keys(priorities).indexOf(row.priority),
      Cell: row => <StatusBadge status={tones[row.priority]}>{priorities[row.priority]}</StatusBadge> },
    { Header: "Status", accessor: "status",
      Cell: row => <StatusBadge status={tones[row.status]}>{statuses[row.status]}</StatusBadge> },
    { Header: "Created", accessor: "created_at", Cell: row => dateTime(row.created_at) },
    { Header: "Actions", accessor: "details", sortable: false, Cell: row => (
      <Button size="sm" variant="outline" colorScheme="teal" onClick={() => setSelected(row.id)}>View ticket</Button>
    ) },
  ];
  return <>
    <TicketTable key={filterKey} rows={rows} columns={columns} />
    {selected !== null && <TicketDetails contacts={contacts} id={selected} onClose={() => setSelected(null)} refresh={refresh} />}
  </>;
}
