import { useState } from "react";
import { Button, Flex, SimpleGrid } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import {
  ConfirmModal, DataTable, FilterSection, SearchFilter, StatusBadge, StatusFilter,
} from "../../../../components/common";
import { spacing } from "../../../../styles/common/spacing";

export default function CommunicationHistory({ store }) {
  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState("");
  const [selected, setSelected] = useState(null);
  const rows = store.drafts.filter(row => (!channel || row.channel === channel)
    && row.subject.toLowerCase().includes(query.trim().toLowerCase()));
  const columns = [
    { Header: "Subject", accessor: "subject" },
    { Header: "Channel", accessor: "channel" },
    { Header: "Audience", accessor: "target", Cell: row => row.target === "all" ? "All retailers" : row.recipients.length + " selected" },
    { Header: "Last saved", accessor: "updated", Cell: row => new Date(row.updated).toLocaleString() },
    { Header: "Status", accessor: "status", sortable: false, Cell: () => <StatusBadge status="info">Draft</StatusBadge> },
    { Header: "Actions", accessor: "actions", sortable: false, Cell: row => (
      <Flex gap={spacing.sm}>
        <Button size="sm" variant="outline" colorScheme="teal" as={Link}
          to={row.channel === "Email" ? "/communication/email" : "/communication/announcements"}
          state={{ draft: row.key }}>Edit</Button>
        <Button size="sm" variant="outline" colorScheme="red" onClick={() => setSelected(row)}>Delete</Button>
      </Flex>
    ) },
  ];
  return <>
    <FilterSection mb={spacing.xl} activeFilterCount={[query.trim(), channel].filter(Boolean).length}
      onReset={() => { setQuery(""); setChannel(""); }}>
      <SimpleGrid columns={{ base: 1, md: 2 }} gap={spacing.md}>
        <SearchFilter label="Search drafts" placeholder="Subject" value={query} onChange={e => { setQuery(e.target.value); }} />
        <StatusFilter label="Channel" options={[{ value: "", label: "All channels" }, { value: "Announcement", label: "Announcements" },
          { value: "Email", label: "Email" }]} value={channel} onChange={e => { setChannel(e.target.value); }} />
      </SimpleGrid>
    </FilterSection>
    <DataTable key={JSON.stringify([channel, query])} columns={columns} data={rows} emptyMessage="No records available" />
    <ConfirmModal isOpen={Boolean(selected)} isDestructive title="Delete draft?" confirmText="Delete"
      message={`Remove “${selected?.subject}” from this browser?`} onClose={() => setSelected(null)}
      onConfirm={() => { if (store.deleteDraft(selected.key)) setSelected(null); }} />
  </>;
}
