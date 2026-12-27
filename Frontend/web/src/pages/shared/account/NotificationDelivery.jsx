import { useEffect, useState } from "react";
import { SimpleGrid, Stack, Switch, Flex } from "@chakra-ui/react";
import { Alert, PrimaryButton, SelectInput, Spinner, Text, TextInput } from "../../../components/common";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";

const url = ENDPOINTS.NOTIFICATION_PREFERENCES;

export default function NotificationDelivery({ refresh }) {
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    api.get(url, { signal: controller.signal })
      .then(({ data }) => setSettings(data))
      .catch(() => {
        if (!controller.signal.aborted) setNotice({ status: "error", text: "Could not load delivery settings." });
      });
    return () => controller.abort();
  }, []);

  if (!settings) return notice ? <Alert status="error">{notice.text}</Alert> : <Spinner />;
  const { types, preferences, timezone } = settings;
  const { channels, quiet_start, quiet_end } = preferences;

  function update(changes) {
    setNotice(null);
    setSettings({ ...settings, preferences: { ...preferences, ...changes } });
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await api.put(url, preferences);
      setNotice({ status: "success", text: "Delivery preferences saved." });
      refresh();
    } catch (err) {
      const errors = err.response?.data;
      setNotice({ status: "error", text: errors?.non_field_errors?.[0] || "Could not save delivery settings." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Stack as="form" spacing={5} onSubmit={save}>
      <Flex as="label" justify="space-between" align="center">
        <Text>Do Not Disturb</Text>
        <Switch colorScheme="teal" isChecked={quiet_start !== null}
          onChange={e => update(e.target.checked
            ? { quiet_start: "22:00", quiet_end: "07:00" }
            : { quiet_start: null, quiet_end: null })} />
      </Flex>
      {quiet_start !== null && (
        <>
          <Text variant="muted">Hide the badge and hold emails during quiet hours ({timezone}).</Text>
          <SimpleGrid columns={2} spacing={4}>
            <TextInput type="time" label="Start" isRequired value={quiet_start.slice(0, 5)}
              onChange={e => update({ quiet_start: e.target.value })} />
            <TextInput type="time" label="End" isRequired value={quiet_end.slice(0, 5)}
              onChange={e => update({ quiet_end: e.target.value })} />
          </SimpleGrid>
        </>
      )}
      <Text>Delivery for new notifications</Text>
      <Text variant="muted">Email uses your account address. If delivery fails, the notification appears in your inbox.</Text>
      <SimpleGrid minChildWidth="min(100%, 17rem)" spacing={5}>
        {Object.entries(types).map(([key, label]) => (
          <SelectInput key={key} label={label} value={channels[key] || "app"}
            onChange={e => update({ channels: { ...channels, [key]: e.target.value } })}>
            <option value="app">In-app only</option>
            <option value="email">Email only</option>
            <option value="both">In-app and email</option>
          </SelectInput>
        ))}
      </SimpleGrid>
      {notice && <Alert status={notice.status}>{notice.text}</Alert>}
      <PrimaryButton type="submit" isLoading={saving}>Save delivery preferences</PrimaryButton>
    </Stack>
  );
}
