import { useEffect, useState } from "react";
import { Box, Button, Checkbox, Flex, Grid, Stack, useToast } from "@chakra-ui/react";
import { FaCopy, FaEdit, FaEnvelope, FaEye, FaSave } from "react-icons/fa";
import {
  Alert, ConfirmModal, DashboardPanel, OutlineButton, PanelLink, PrimaryButton, RefreshButton,
  SearchFilter, SelectInput, TableLoader, Text, TextArea, TextInput,
} from "../../../../components/common";
import { panels } from "../../../../styles/components/layout/dashboardPanels";
import { spacing } from "../../../../styles/common/spacing";
import { loadSource } from "../../platform-reports/shared/loadReport";
import { audienceFor, mailDraft } from "./audience";

const blank = { subject: "", body: "", target: "all", recipients: [] };

export default function Composer({ channel, initial, store }) {
  const toast = useToast();
  const email = channel === "Email";
  const [draft, setDraft] = useState(initial ?? blank);
  const [replacement, setReplacement] = useState(null);
  const [search, setSearch] = useState("");
  const [retailers, setRetailers] = useState(null);
  const [version, setVersion] = useState(0);
  const { subject, body, target, recipients } = draft;
  const valid = Boolean(subject.trim() && body.trim());

  useEffect(() => {
    const controller = new AbortController();
    loadSource("retailers", controller.signal).then(rows => {
      if (!controller.signal.aborted) setRetailers(rows);
    }).catch(() => {
      if (!controller.signal.aborted) setRetailers(false);
    });
    return () => controller.abort();
  }, [version]);

  const { audience, emails, missing } = audienceFor(retailers || [], draft);
  const link = email && !missing ? mailDraft(emails, subject, body) : "";
  const choices = (retailers || []).filter(row =>
    [row.name, row.email].some(text => text?.toLowerCase().includes(search.trim().toLowerCase())));
  const update = changes => setDraft(current => ({ ...current, ...changes }));

  function applyTemplate(template) {
    update({ subject: template.subject, body: template.body });
    setReplacement(null);
  }

  function save() {
    const next = {
      ...draft, key: draft.key ?? crypto.getRandomValues(new Uint32Array(4)).join("-"), channel, updated: Date.now(),
      recipients: target === "all" ? [] : recipients,
    };
    if (store.saveDraft(next)) setDraft(next);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(subject + "\n\n" + body);
      toast({ title: "Message copied", status: "success" });
    } catch {
      toast({ title: "Copy unavailable. Select the preview text to copy it.", status: "error" });
    }
  }

  return (
    <Grid sx={panels.grid}>
      <DashboardPanel title={email ? "Compose email" : "Create announcement"} icon={FaEdit}
        action={<PanelLink to="/settings/notification-templates">Manage templates</PanelLink>}>
        <Stack spacing={spacing.lg}>
          <SelectInput label="Insert template" value="" placeholder="Choose a template" onChange={e => {
            const template = store.templates.find(item => item.key === e.target.value);
            if (!template) return;
            if (subject || body) setReplacement(template);
            else applyTemplate(template);
          }}>
            {store.templates.map(item => <option key={item.key} value={item.key}>{item.name}</option>)}
          </SelectInput>
          <TextInput label={email ? "Subject" : "Title"} value={subject} maxLength={180}
            onChange={e => update({ subject: e.target.value })} />
          <TextArea label="Message" rows={7} value={body} onChange={e => update({ body: e.target.value })} />
          <SelectInput label="Audience" value={target} onChange={e => update({ target: e.target.value })}>
            <option value="all">All retailers</option>
            <option value="selected">Selected retailers</option>
          </SelectInput>
          {retailers === null ? <TableLoader rows={1} /> : retailers === false ? (
            <Alert status="warning">Could not load retailers.
              <RefreshButton onClick={() => { setRetailers(null); setVersion(v => v + 1); }}>Retry</RefreshButton>
            </Alert>
          ) : target === "selected" && <>
            <SearchFilter label="Find retailer" placeholder="Name or email" value={search} onChange={e => setSearch(e.target.value)} />
            <Stack maxH="14rem" overflowY="auto">
              {choices.length === 0 && <Text variant="muted">No records available</Text>}
              {choices.map(row => (
                <Checkbox key={row.id} isChecked={recipients.includes(row.id)} onChange={e => update({
                  recipients: e.target.checked ? [...recipients, row.id] : recipients.filter(id => id !== row.id),
                })}>{row.name} · {row.email || "No email"}</Checkbox>
              ))}
            </Stack>
            <OutlineButton sx={panels.compactButton} isDisabled={!recipients.length}
              onClick={() => update({ recipients: [] })}>Clear selection</OutlineButton>
          </>}
          <Flex gap={spacing.sm} wrap="wrap">
            <PrimaryButton sx={panels.headerButton} leftIcon={<FaSave />} onClick={save}
              isDisabled={!valid || store.unavailable || (target === "selected" && !recipients.length)}>
              {draft.key ? "Update draft" : "Save draft"}
            </PrimaryButton>
            <OutlineButton sx={panels.headerButton} isDisabled={!valid} leftIcon={<FaCopy />} onClick={copy}>Copy message</OutlineButton>
            {draft.key && <OutlineButton sx={panels.headerButton} onClick={() => {
              setDraft(blank);
              setSearch("");
            }}>New draft</OutlineButton>}
          </Flex>
        </Stack>
      </DashboardPanel>
      <DashboardPanel title="Preview" tone="violet" icon={FaEye}>
        <Stack spacing={spacing.lg} overflowWrap="anywhere">
          <Text variant="muted">{target === "all" ? "All retailers" : "Selected retailers"}
            {retailers && ` · ${audience.length} retailer(s)`}{email && retailers && ` · ${emails.length} unique email(s)`}</Text>
          {missing > 0 && retailers && <Alert status="warning">Some selected retailers are no longer available. Clear and reselect the audience.</Alert>}
          {retailers && audience.length > 0 && <Box as="details">
            <summary>Review audience</summary>
            <Stack maxH="12rem" overflowY="auto" mt={spacing.sm}>
              {audience.map(row => <Text key={row.id}>{row.name}{email && " · " + (row.email || "No email")}</Text>)}
            </Stack>
          </Box>}
          <Text fontWeight="bold">{subject || "Your subject will appear here"}</Text>
          <Text whiteSpace="pre-wrap">{body || "Your message will appear here"}</Text>
          {email && <>
            {emails.length < audience.length && <Alert status="warning">Missing, unsupported or duplicate addresses are excluded.</Alert>}
            {valid && emails.length > 0 && !missing && !link && <Alert status="warning">Select fewer recipients or shorten the message to open it in your email app.</Alert>}
            <Button leftIcon={<FaEnvelope />} colorScheme="teal" isDisabled={!link} onClick={() => window.location.assign(link)}>
              Open BCC draft in email app
            </Button>
            <Text variant="muted">Check the BCC list in your email app before sending. Delivery is not tracked here.</Text>
          </>}
        </Stack>
      </DashboardPanel>
      <ConfirmModal isOpen={Boolean(replacement)} onClose={() => setReplacement(null)} title="Replace message?"
        message="The template will replace the current subject and message." confirmText="Replace"
        onConfirm={() => applyTemplate(replacement)} />
    </Grid>
  );
}
