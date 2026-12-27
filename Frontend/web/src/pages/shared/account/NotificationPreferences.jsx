import NotificationDelivery from "./NotificationDelivery";
import { Flex, Stack, Switch } from "@chakra-ui/react";
import { FaBell } from "react-icons/fa";
import { useOutletContext } from "react-router-dom";
import {
  Alert,
  DashboardPanel,
  PanelLink,
  SelectInput,
  Text,
} from "../../../components/common";
import { spacing } from "../../../styles/common/spacing";

export default function NotificationPreferences() {
  const {
    notifications: { preferences, updatePreferences, storageError, refresh },
  } = useOutletContext();
  return (
    <DashboardPanel
      title="Notification Preferences"
      icon={FaBell}
      tone="amber"
      action={<PanelLink to="/notifications">View notifications</PanelLink>}
    >
      <Stack spacing={spacing.lg}>
        <Text variant="muted">
          The badge and dropdown settings apply in this browser.
        </Text>
        {storageError && (
          <Alert status="warning">
            Preferences could not be saved. Changes apply to this session only.
          </Alert>
        )}
        <Flex as="label" align="center" justify="space-between">
          <Text>Show unread count</Text>
          <Switch
            colorScheme="teal"
            isChecked={preferences.badge}
            onChange={(e) => updatePreferences({ badge: e.target.checked })}
          />
        </Flex>
        <SelectInput
          label="Notifications shown in the dropdown"
          value={preferences.limit}
          onChange={(e) => updatePreferences({ limit: Number(e.target.value) })}
        >
          {[3, 5, 10].map((number) => (
            <option key={number} value={number}>
              {number} most recent
            </option>
          ))}
        </SelectInput>
        <NotificationDelivery refresh={refresh} />
      </Stack>
    </DashboardPanel>
  );
}
