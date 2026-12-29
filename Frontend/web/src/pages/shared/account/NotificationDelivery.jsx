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
    <Stack as="form" spacing={4} onSubmit={save} borderTopWidth="1px" pt={4}>
      <Flex gap={3} justify="space-between" align="center">
        <Text as="label" htmlFor="quiet-hours" sx={{ fontWeight: 600 }}>Do Not Disturb</Text>
        <Switch id="quiet-hours" colorScheme="teal" isChecked={quiet_start !== null}
          onChange={e => update(e.target.checked
            ? { quiet_start: "22:00", quiet_end: "07:00" }
            : { quiet_start: null, quiet_end: null })} />
      </Flex>
      {quiet_start !== null && (
        <>
          <Text variant="muted">Hide the badge and hold emails during quiet hours ({timezone}).</Text>
          <SimpleGrid minChildWidth="min(100%, 10rem)" spacing={4}>
            <TextInput size="sm" type="time" label="Start" isRequired value={quiet_start.slice(0, 5)}
              onChange={e => update({ quiet_start: e.target.value })} />
            <TextInput size="sm" type="time" label="End" isRequired value={quiet_end.slice(0, 5)}
              onChange={e => update({ quiet_end: e.target.value })} />
          </SimpleGrid>
        </>
      )}
      <Stack spacing={1} borderTopWidth="1px" pt={4}>
        <Text as="h3" sx={{ fontWeight: 600 }}>Delivery by notification type</Text>
        <Text variant="muted">Emails go to your account address. If delivery fails, check your in-app inbox.</Text>
      </Stack>
      <SimpleGrid minChildWidth="min(100%, 14rem)" spacing={4}>
        {Object.entries(types).map(([key, label]) => (
          <SelectInput size="sm" key={key} label={label} value={channels[key] || "app"}
            onChange={e => update({ channels: { ...channels, [key]: e.target.value } })}>
            <option value="app">In-app only</option>
            <option value="email">Email only</option>
            <option value="both">In-app and email</option>
          </SelectInput>
        ))}
      </SimpleGrid>
      {notice && <Alert status={notice.status}>{notice.text}</Alert>}
      <Flex justify="flex-end">
        <PrimaryButton type="submit" isLoading={saving} sx={{ width: { base: "100%", sm: "auto" } }}>
          Save delivery preferences
        </PrimaryButton>
      </Flex>
    </Stack>
  );
}
