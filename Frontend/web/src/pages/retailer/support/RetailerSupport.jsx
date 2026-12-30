import ActionMenu from "../../../components/common/table/ActionMenu";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Alert, Box, Button, Flex, FormControl, FormLabel, Heading,
  MenuItem, SimpleGrid, Stack, Text, useToast,
} from "@chakra-ui/react";
import { FaPaperPlane, FaPlus } from "react-icons/fa";
import {
  AppModal, DataTable, FormCard, PageHeader, PageNavigation, RefreshButton, SelectInput, StatusBadge,
  TableLoader, TextArea, TextInput,
} from "../../../components/common";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import useAuth from "../../../hooks/useAuth";
import TicketDetails from "../../platform-owner/support-center/all-support-tickets/TicketDetails";
import { loadTickets } from "../../platform-owner/support-center/shared/supportApi";
import { dateTime, fileError, fileTypes, priorities, statuses, tones } from "../../platform-owner/support-center/shared/tickets";

function CreateTicket({ onClose, onCreated }) {
  const toast = useToast();
  const [subject, setSubject] = useState("");
  const [priority, setPriority] = useState("medium");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (busy || !subject.trim() || !description.trim() || fileError(file)) return;
    setBusy(true);
    setError("");
    try {
      const response = await api.post(ENDPOINTS.CREATE_SUPPORT_TICKET, {
        subject: subject.trim(), description: description.trim(), priority,
      });
      const ticket = response.data.data;
      let uploadFailed = false;
      if (file) {
        const body = new FormData();
        body.append("file", file);
        try {
          await api.post(ENDPOINTS.SUPPORT_ATTACHMENTS(ticket.id), body);
        } catch {
          uploadFailed = true;
        }
      }
      toast({
        title: ticket.ticket_number + " created",
        status: uploadFailed ? "warning" : "success",
        description: uploadFailed ? "Attachment upload failed. Attach the file to a reply on this ticket." : undefined,
        isClosable: true,
      });
      onCreated(ticket.id);
    } catch (err) {
      const data = err.response?.data;
      setError(data?.message || data?.detail || data?.subject?.[0] || data?.description?.[0] ||
        "Could not confirm submission. Check My Tickets before trying again.");
      setBusy(false);
    }
  }

  return <AppModal isOpen title="Create Ticket" size="2xl" onClose={() => !busy && onClose()}>
    <Stack as="form" spacing={5} onSubmit={submit}>
      {error && <Alert status="error">{error}</Alert>}
      <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
        <TextInput label="Subject" maxLength={255} value={subject} isRequired isDisabled={busy}
          onChange={e => setSubject(e.target.value)} />
        <SelectInput label="Priority" value={priority} isDisabled={busy} onChange={e => setPriority(e.target.value)}>
          {Object.entries(priorities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </SelectInput>
      </SimpleGrid>
      <TextArea label="Describe the issue" rows={6} value={description} isRequired isDisabled={busy}
        onChange={e => setDescription(e.target.value)} />
      <FormControl>
        <FormLabel fontSize="sm">Screenshot or document (optional, up to 10 MB)</FormLabel>
        <Box as="input" type="file" aria-label="Attachment" maxW="100%" accept={fileTypes}
          disabled={busy} onChange={e => setFile(e.target.files?.[0] || null)} />
        {fileError(file) && <Alert status="warning">{fileError(file)}</Alert>}
      </FormControl>
      <Text fontSize="sm">Include the steps that caused the issue. Remove customer details, passwords and payment information from screenshots.</Text>
      <Flex gap={3} wrap="wrap">
        <Button type="submit" leftIcon={<FaPaperPlane />} colorScheme="teal" isLoading={busy}
          isDisabled={!subject.trim() || !description.trim() || Boolean(fileError(file))}>Submit ticket</Button>
        <Button onClick={onClose} variant="outline" isDisabled={busy}>Cancel</Button>
      </Flex>
    </Stack>
  </AppModal>;
}

function ContactSupport({ onCreate, onTickets }) {
  const email = import.meta.env.VITE_SUPPORT_EMAIL?.trim();
  const phone = import.meta.env.VITE_SUPPORT_PHONE?.trim();
  return <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
    <FormCard><Stack spacing={3} align="start">
      <Heading size="md">Report a new issue</Heading>
      <Text>Send a ticket to the platform support team. Include your branch, the affected page and any error message.</Text>
      <Button onClick={onCreate} colorScheme="teal">Create ticket</Button>
      {email && <Button as="a" variant="link" href={"mailto:" + email}>{email}</Button>}
      {phone && <Button as="a" variant="link" href={"tel:" + phone}>{phone}</Button>}
    </Stack></FormCard>
    <FormCard><Stack spacing={3} align="start">
      <Heading size="md">Follow up on a ticket</Heading>
      <Text>Open your existing ticket to check its status, read replies or add another screenshot.</Text>
      <Button onClick={onTickets} variant="outline">View my tickets</Button>
    </Stack></FormCard>
  </SimpleGrid>;
}

export default function RetailerSupport() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const selected = params.get("ticket");
  const panel = params.get("panel");
  const section = params.get("view") || "mine";
  const view = section === "mine" ? {} : { view: section };
  const closePanel = () => setParams(view, { replace: true });
  const onCreate = () => setParams({ ...view, panel: "create" });
  const [tickets, setTickets] = useState(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const allowed = section === "active" ? ["open", "in_progress"] :
    section === "resolved" ? ["resolved", "closed"] : Object.keys(statuses);

  function refresh() {
    setFailed(false);
    setTickets(null);
    setVersion(value => value + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    loadTickets(controller.signal).then(rows => {
      if (!controller.signal.aborted) setTickets(rows);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [version]);

  const query = search.trim().toLowerCase();
  const rows = (tickets || []).filter(row =>
    (section !== "mine" || row.created_by_name === user?.username) &&
    allowed.includes(row.status) && (!status || row.status === status) &&
    (!priority || row.priority === priority) &&
    [row.subject, row.ticket_number, row.branch_name, row.created_by_name].some(value => value?.toLowerCase().includes(query)));

  const open = row => setParams({ ...view, ticket: row.id });
  const columns = [
    { Header: "Ticket", accessor: "ticket_number" },
    { Header: "Subject", accessor: "subject", Cell: row => <Button variant="link" colorScheme="teal"
      textAlign="left" whiteSpace="normal" overflowWrap="anywhere" onClick={() => open(row)}>{row.subject}</Button> },
    { Header: "Branch", accessor: "branch_name", Cell: row => row.branch_name || "Retailer-wide" },
    { Header: "Priority", accessor: "priority", Cell: row => <StatusBadge status={tones[row.priority]}>{priorities[row.priority]}</StatusBadge> },
    { Header: "Status", accessor: "status", Cell: row => <StatusBadge status={tones[row.status]}>{statuses[row.status]}</StatusBadge> },
    { Header: "Created", accessor: "created_at", Cell: row => dateTime(row.created_at) },
    { Header: "Actions", accessor: "actions", sortable: false, Cell: row => <ActionMenu label={"Actions for " + row.ticket_number}>
      <MenuItem onClick={() => open(row)}>View ticket</MenuItem>
    </ActionMenu> },
  ];
  return <>
    <PageNavigation fallback="/dashboard" />
    <Stack spacing={4} minW={0}>
      <PageHeader title="Support Desk" subtitle="Track requests and reply to the support team.">
        <Button variant="outline" onClick={() => setParams({ ...view, panel: "contact" })}>Contact Support</Button>
        <Button onClick={onCreate} colorScheme="teal" leftIcon={<FaPlus />}>Create Ticket</Button>
      </PageHeader>
      <Flex gap={2} wrap="wrap">
        {Object.entries({ mine: "My Tickets", active: "Open Tickets", resolved: "Resolved Tickets" }).map(([key, label]) =>
          <Button key={key} size="sm" colorScheme="teal" aria-pressed={section === key}
            variant={section === key ? "solid" : "outline"}
            onClick={() => { setStatus(""); setParams(key === "mine" ? {} : { view: key }); }}>
            {label}
          </Button>)}
      </Flex>
      <Flex gap={3} align="center" wrap="wrap">
        <Box flex="2 1 240px"><TextInput label="Search tickets" value={search} onChange={e => setSearch(e.target.value)} /></Box>
        <Box flex="1 1 150px"><SelectInput label="Status" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {allowed.map(key => <option key={key} value={key}>{statuses[key]}</option>)}
        </SelectInput></Box>
        <Box flex="1 1 150px"><SelectInput label="Priority" value={priority} onChange={e => setPriority(e.target.value)}>
          <option value="">All priorities</option>
          {Object.entries(priorities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </SelectInput></Box>
        <RefreshButton loading={!failed && !tickets} onClick={refresh}>{failed ? "Retry" : "Refresh"}</RefreshButton>
      </Flex>
      {failed ? <Alert status="error">Could not load tickets. Please retry.</Alert> : !tickets ? <TableLoader rows={4} /> :
        <DataTable key={[section, status, priority, search].join("/")} columns={columns} data={rows} emptyMessage="No matching tickets."
          emptyAction={(search || status || priority) && (
            <Button size="sm" onClick={() => { setSearch(""); setStatus(""); setPriority(""); }}>Clear filters</Button>
          )} />}
      {panel === "create" ? (
        <CreateTicket onClose={closePanel} onCreated={id => {
          setStatus("");
          setSearch("");
          setPriority("");
          refresh();
          setParams({ ticket: id }, { replace: true });
        }} />
      ) : panel === "contact" ? (
        <AppModal isOpen title="Contact Support" size="2xl" onClose={closePanel}>
          <ContactSupport onCreate={onCreate} onTickets={() => { setStatus(""); setParams({}); }} />
        </AppModal>
      ) : /^[1-9]\d*$/.test(selected) && (
        <TicketDetails retailerView id={selected} refresh={refresh} onClose={closePanel} />
      )}
    </Stack>
  </>;
}
