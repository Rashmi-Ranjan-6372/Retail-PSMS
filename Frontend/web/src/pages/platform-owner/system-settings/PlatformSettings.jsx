import SettingsPanel from "../../shared/settings/SettingsPanel";
import { useEffect, useState } from "react";
import {
  Box, Button, Flex, Grid, Heading, Stack,
} from "@chakra-ui/react";
import { Link } from "react-router-dom";

import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import FormCard from "../../../components/common/cards/FormCard";
import PageHeader from "../../../components/common/layout/PageHeader";
import PageNavigation from "../../../components/common/layout/PageNavigation";
import SettingsActivity from "./SettingsActivity";

const sections = [
  { key: "deployment", endpoint: ENDPOINTS.PLATFORM_SETTINGS },
  { key: "backup", endpoint: ENDPOINTS.BACKUP_SCHEDULE },
];

export default function PlatformSettings() {
  const [results, setResults] = useState({});


  useEffect(() => {
    const controller = new AbortController();

    for (const { key, endpoint } of sections) {
      api.get(endpoint, { signal: controller.signal }).then(({ data }) => {
        if (!controller.signal.aborted) {
          setResults((previous) => ({ ...previous, [key]: { data: data.data } }));
        }
      }).catch((error) => {
        if (controller.signal.aborted) return;
        const unconfigured = key === "backup" && error.response?.status === 404;
        setResults((previous) => ({ ...previous, [key]: { failed: !unconfigured } }));
      });
    }

    return () => controller.abort();
  }, []);

  const deployment = results.deployment?.data;
  const backup = results.backup?.data;
  const backupStatus = backup && (backup.is_active
    ? { label: "Enabled", color: "green" }
    : { label: "Paused", color: "orange" });
  const awaitingFirstBackup = backup?.is_active && !backup.last_run_at;

  return (
    <Box>
      <PageNavigation fallback="/dashboard" />
      <PageHeader title="General Settings" subtitle="Deployment, backups and recent settings activity." />
      <Grid
        templateColumns={{ base: "minmax(0, 1fr)", lg: "minmax(0, 2fr) minmax(0, 3fr)" }}
        alignItems="start"
        gap={3}
      >
        <Stack spacing={3}>
          <SettingsPanel
            title="Deployment"
            result={results.deployment}
            fields={deployment && [
              ["Language", deployment.language],
              ["Time zone", deployment.timezone],
              ["Default sender", deployment.default_from_email],
            ]}
          />
          <SettingsPanel
            title="Automatic backups"
            result={results.backup}
            status={backupStatus}
            emptyMessage="No automatic backup schedule is configured."
            fields={backup && !awaitingFirstBackup ? [
              ["Last successful scheduled run", backup.last_run_at
                ? new Date(backup.last_run_at).toLocaleString()
                : "No run recorded"],
            ] : []}
            warning={awaitingFirstBackup ? "No successful scheduled backup has been recorded." : undefined}
            action={{ path: "/backups/operations", label: "Manage backups" }}
          />
        </Stack>
        <Stack spacing={3}>
          <FormCard>
            <Heading as="h2" size="sm" mb={3}>Communication settings</Heading>
            <Flex wrap="wrap" gap={3}>
              <Button as={Link} variant="outline" colorScheme="teal" to="/settings/email">Email Configuration</Button>
              <Button as={Link} variant="outline" colorScheme="teal" to="/settings/notification-templates">Notification Templates</Button>
            </Flex>
          </FormCard>
          <SettingsActivity />
        </Stack>
      </Grid>
    </Box>
  );
}
