import RetailerContact from "../../../retailer/support/RetailerContact";
import { useEffect, useState } from "react";
import { Box, Flex, Stack, useToast } from "@chakra-ui/react";
import { FaPaperPlane, FaSave } from "react-icons/fa";
import {
  Alert, AppModal, FilterButtons, Heading, PrimaryButton, RefreshButton, StatusBadge,
  StatusFilter, TableLoader, Text, TextArea, TextInput,
} from "../../../../components/common";
import { spacing } from "../../../../styles/common/spacing";
import { changeStatus, loadTicket, sendReply } from "../shared/supportApi";
import { API_BASE_URL } from "../../../../api/endpoints";
import { category, dateTime, fileError, fileTypes, options, priorities, statuses, tones } from "../shared/tickets";

const tabs = options({ conversation: "Conversation", status: "Update status", activity: "Activity" });

function Attachment({ attachment }) {
  const base = new URL(API_BASE_URL, window.location.href);
  const url = attachment.file && URL.canParse(attachment.file, base) ? new URL(attachment.file, base) : null;
  if (!url || url.origin !== base.origin || !["http:", "https:"].includes(url.protocol)) {
    return <Text variant="muted">Attachment unavailable</Text>;
  }
  return (
    <Text as="a" href={url.href} target="_blank" rel="noopener noreferrer" textDecoration="underline">
      {url.pathname.split("/").pop()} · {attachment.uploaded_by_name || "Unknown sender"}
    </Text>
  );
}

function History({ entries, activity = false }) {
  if (!entries.length) return <Text variant="muted">{activity ? "No activity recorded" : "No replies yet"}</Text>;
  return [...entries].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)).map(item => (
    <Box key={item.id} borderTopWidth="1px" pt={spacing.md}>
      <Flex align="center" gap={spacing.sm} wrap="wrap">
        <Text fontWeight="semibold">{item.sender_name || item.user_name || "Account unavailable"}</Text>
        {item.is_platform_reply && <StatusBadge status="info">Support</StatusBadge>}
        <Text variant="muted">{dateTime(item.created_at)}</Text>
      </Flex>
      {activity && <Text>{item.action}</Text>}
      <Text whiteSpace="pre-wrap">{activity ? item.remarks : item.message}</Text>
    </Box>
  ));
}

export default function TicketDetails({ id, onClose, refresh, contacts, retailerView = false }) {
  const toast = useToast();
  const [tab, setTab] = useState("conversation");
  const [ticket, setTicket] = useState(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState("");
  const [remarks, setRemarks] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    loadTicket(id, controller.signal).then(data => {
      if (!controller.signal.aborted) {
        setTicket(data);
        setStatus(data.status);
      }
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [id, version]);

  function reload() {
    setTicket(null);
    setFailed(false);
    setVersion(v => v + 1);
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const updating = tab === "status";
    if (updating ? status === ticket.status : !reply.trim() || fileError(file) || ticket.status === "closed") return;
    setBusy(true);
    setError("");
    try {
      if (updating) {
        await changeStatus(id, status, remarks);
        setRemarks("");
        refresh();
      } else {
        await sendReply(id, reply, file);
        setFile(null);
        setReply("");
      }
      toast({ title: updating ? "Ticket status updated" : "Reply sent", status: "success" });
      reload();
    } catch (err) {
      const message = err.response?.data?.message;
      setError(typeof message === "string" ? message : "Could not confirm the update. Check the conversation before retrying.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppModal isOpen onClose={() => !busy && onClose()} title="Ticket details" size="2xl">
      {failed ? <Stack>
        <Alert status="error">Could not load the ticket.</Alert>
        <RefreshButton onClick={reload}>Retry</RefreshButton>
      </Stack> : !ticket ? <TableLoader rows={3} /> : (
        <Stack spacing={spacing.md} maxH="70vh" overflowY="auto" overflowWrap="anywhere" pr={spacing.sm}>
          <Heading variant="card">{ticket.subject}</Heading>
          <Flex gap={spacing.sm} wrap="wrap">
            <StatusBadge status={tones[ticket.status]}>{statuses[ticket.status]}</StatusBadge>
            <StatusBadge status={tones[ticket.priority]}>{priorities[ticket.priority]}</StatusBadge>
            <Text>{category(ticket)}</Text>
          </Flex>
          {retailerView ? <Text>{ticket.ticket_number} · {ticket.branch_name || ticket.retailer_name}</Text>
            : <RetailerContact ticket={ticket} contacts={contacts} detail />}
          <Text>Submitted by {ticket.created_by_name || "Unknown user"} · {dateTime(ticket.created_at)}</Text>
          <Text variant="muted">{ticket.assigned_to_name ? "Assigned to " + ticket.assigned_to_name : "Unassigned"}</Text>
          <Text whiteSpace="pre-wrap">{ticket.description}</Text>
          <FilterButtons label="Ticket sections" options={retailerView ? tabs.filter(item => item.value !== "status") : tabs} value={tab}
            onChange={value => { if (!busy) { setTab(value); setFile(null); setError(""); } }} />
          {error && <Alert status="error">{error}</Alert>}
          {tab === "activity" && <History activity entries={ticket.activities} />}
          {tab === "conversation" && <>
            <History entries={ticket.messages} />
            {ticket.attachments.length > 0 && <Heading variant="card">Attachments</Heading>}
            {ticket.attachments.map(item => <Attachment key={item.id} attachment={item} />)}
            {ticket.status === "closed" ? <Alert>{retailerView ? "This ticket is closed. Create a new ticket if you need more help." : "Reopen this ticket to send a reply."}</Alert> : (
              <Stack as="form" onSubmit={submit} spacing={spacing.md}>
                <TextArea label="Reply" value={reply} onChange={e => setReply(e.target.value)} isDisabled={busy} />
                <Text as="label" variant="muted">
                  Optional attachment · Up to 10 MB
                  <input type="file" accept={fileTypes} disabled={busy} onChange={e => setFile(e.target.files[0] ?? null)} />
                </Text>
                {file && <Text variant="muted">Attached · {file.name}</Text>}
                {fileError(file) && <Alert status="warning">{fileError(file)}</Alert>}
                <PrimaryButton type="submit" leftIcon={<FaPaperPlane />} isLoading={busy}
                  isDisabled={!reply.trim() || Boolean(fileError(file))}>Send reply</PrimaryButton>
              </Stack>
            )}
          </>}
          {!retailerView && tab === "status" && (
            <Stack as="form" onSubmit={submit} spacing={spacing.md}>
              <StatusFilter label="Status" options={options(statuses)} value={status}
                onChange={e => setStatus(e.target.value)} isDisabled={busy} />
              <TextInput label="Remarks (optional)" value={remarks} onChange={e => setRemarks(e.target.value)} isDisabled={busy} />
              {status === "closed" && ticket.status !== status && <Alert status="warning">Closing the ticket stops replies until it is reopened.</Alert>}
              <PrimaryButton type="submit" leftIcon={<FaSave />} isLoading={busy} isDisabled={status === ticket.status}>
                Update status
              </PrimaryButton>
            </Stack>
          )}
        </Stack>
      )}
    </AppModal>
  );
}
