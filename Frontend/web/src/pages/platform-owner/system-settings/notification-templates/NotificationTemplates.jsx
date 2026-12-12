import { useState } from "react";
import { Box, Flex, Grid, Stack } from "@chakra-ui/react";
import { FaEnvelope, FaFileAlt, FaSave } from "react-icons/fa";
import {
  Alert, ConfirmModal, DashboardPanel, OutlineButton, PageHeader, PageNavigation, PanelLink,
  PrimaryButton, SelectInput, Text, TextArea, TextInput,
} from "../../../../components/common";
import { panels } from "../../../../styles/components/layout/dashboardPanels";
import { spacing } from "../../../../styles/common/spacing";
import useCommunications from "../../communication-center/shared/useCommunications";

export default function NotificationTemplates() {
  const { templates, saveTemplate, unavailable } = useCommunications();
  const [selected, setSelected] = useState(templates[0].key);
  const [changes, setChanges] = useState({});
  const [reset, setReset] = useState(false);
  const template = templates.find(item => item.key === selected);
  const { subject, body } = changes[selected] ?? template;
  const field = key => ({
    value: key === "subject" ? subject : body,
    onChange: e => setChanges({ ...changes, [selected]: { subject, body, [key]: e.target.value } }),
  });

  function commit(value) {
    if (saveTemplate(selected, value)) {
      const next = { ...changes };
      delete next[selected];
      setChanges(next);
      setReset(false);
    }
  }

  return (
    <Box>
      <PageNavigation fallback="/settings/platform" />
      <PageHeader title="Notification Templates" subtitle="Reusable messages for announcements and email drafts.">
        <PanelLink to="/communication/announcements">Communication Center</PanelLink>
      </PageHeader>
      <Alert status={unavailable ? "error" : "info"} mb={spacing.lg}>
        {unavailable ? "Browser storage is unavailable." : "Changes apply to new drafts in this browser only. Automated platform messages stay unchanged."}
      </Alert>
      <Grid sx={panels.grid}>
        <DashboardPanel title="Edit template" icon={FaFileAlt}>
          <Stack spacing={spacing.lg}>
            <SelectInput label="Template" value={selected} onChange={e => setSelected(e.target.value)}>
              {templates.map(item => <option key={item.key} value={item.key}>{item.name}{changes[item.key] ? " *" : ""}</option>)}
            </SelectInput>
            <TextInput label="Subject" maxLength={180} {...field("subject")} />
            <TextArea label="Message" rows={8} {...field("body")} />
            <Flex wrap="wrap" gap={spacing.sm}>
              <PrimaryButton sx={panels.headerButton} leftIcon={<FaSave />} isDisabled={unavailable || !subject.trim() || !body.trim() || !changes[selected]}
                onClick={() => commit({ subject: subject.trim(), body: body.trim() })}>Save template</PrimaryButton>
              <OutlineButton sx={panels.headerButton} isDisabled={unavailable} onClick={() => setReset(true)}>Restore default</OutlineButton>
            </Flex>
          </Stack>
        </DashboardPanel>
        <DashboardPanel title="Preview" icon={FaEnvelope} tone="violet">
          <Stack spacing={spacing.lg} overflowWrap="anywhere">
            <Text fontWeight="bold">{subject}</Text>
            <Text whiteSpace="pre-wrap">{body}</Text>
          </Stack>
        </DashboardPanel>
      </Grid>
      <ConfirmModal isOpen={reset} onClose={() => setReset(false)} title="Restore default template?"
        message={`Replace your changes to ${template.name} with the original text?`} confirmText="Restore"
        onConfirm={() => commit(null)} />
    </Box>
  );
}
