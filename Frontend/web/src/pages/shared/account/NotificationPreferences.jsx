import NotificationDelivery from "./NotificationDelivery";
import { Flex, SimpleGrid, Stack, Switch } from "@chakra-ui/react";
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
        <Stack spacing={1}>
          <Text as="h3" sx={{ fontWeight: 600 }}>In this browser</Text>
          <Text variant="muted">Changes to the badge and dropdown are saved automatically.</Text>
        </Stack>
        {storageError && (
          <Alert status="warning">
            Preferences could not be saved. Changes apply to this session only.
          </Alert>
        )}
        <SimpleGrid minChildWidth="min(100%, 14rem)" spacing={4}>
          <Flex gap={3} align="center" justify="space-between">
            <Text as="label" htmlFor="unread-count">Show unread count</Text>
            <Switch
              id="unread-count"
              colorScheme="teal"
              isChecked={preferences.badge}
              onChange={(e) => updatePreferences({ badge: e.target.checked })}
            />
          </Flex>
          <SelectInput
            size="sm"
            label="Dropdown limit"
            value={preferences.limit}
            onChange={(e) => updatePreferences({ limit: Number(e.target.value) })}
          >
            {[3, 5, 10].map((number) => (
              <option key={number} value={number}>
                {number} most recent
              </option>
            ))}
          </SelectInput>
        </SimpleGrid>
        <NotificationDelivery refresh={refresh} />
      </Stack>
    </DashboardPanel>
  );
}
