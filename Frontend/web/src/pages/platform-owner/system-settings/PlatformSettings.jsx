import { useEffect, useState } from "react";
import {
  Alert, AlertIcon, Badge, Box, Button, Flex, Grid, Heading, Spinner, Stack, Text,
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

function SettingsPanel({ title, result, status, action, fields = [], emptyMessage, warning }) {
  return (
    <FormCard sx={{ display: "flex", flexDirection: "column", p: { base: 3, md: 4 } }}>
      <Flex align="center" justify="space-between" wrap="wrap" gap={2} mb={3}>
        <Heading as="h2" size="sm">{title}</Heading>
        {status && <Badge colorScheme={status.color}>{status.label}</Badge>}
      </Flex>
      {!result && <Spinner size="sm" aria-label={`Loading ${title.toLowerCase()}`} />}
      {result?.failed && <Text role="alert" fontSize="sm">Could not load {title.toLowerCase()}.</Text>}
      {result && !result.failed && !result.data && <Text fontSize="sm">{emptyMessage}</Text>}
      {result?.data && fields.length > 0 && (
        <Stack as="dl" spacing={0} m={0} fontSize="sm">
          {fields.map(([label, value]) => (
            <Box key={label} py={2} borderTopWidth="1px">
              <Text as="dt" fontSize="xs" color="var(--app-text-secondary)">{label}</Text>
              <Text as="dd" m={0} fontWeight="medium" overflowWrap="anywhere">{value}</Text>
            </Box>
          ))}
        </Stack>
      )}
      {warning && (
        <Alert status="warning" px={2} py={2} fontSize="sm" borderRadius="md">
          <AlertIcon />
          {warning}
        </Alert>
      )}
      {action && (
        <Flex mt="auto" pt={3}>
          <Button as={Link} to={action.path} size="sm" variant="outline">
            {action.label}
          </Button>
        </Flex>
      )}
    </FormCard>
  );
}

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
