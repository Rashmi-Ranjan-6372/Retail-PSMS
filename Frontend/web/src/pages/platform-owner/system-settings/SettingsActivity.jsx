import { useEffect, useState } from "react";
import { Box, Grid, Heading, Spinner, Text } from "@chakra-ui/react";

import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import FormCard from "../../../components/common/cards/FormCard";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export default function SettingsActivity({ version }) {
  const [entries, setEntries] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api.get(ENDPOINTS.PLATFORM_SETTINGS_ACTIVITY, { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setEntries(data.data);
        setFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [version]);

  return (
    <FormCard as="section" aria-labelledby="settings-activity" sx={{ p: { base: 3, md: 4 } }}>
      <Heading as="h2" id="settings-activity" size="sm" mb={3}>Recent Settings Activity</Heading>
      {failed && <Text role="alert" fontSize="sm">Could not load settings activity.</Text>}
      {!entries && !failed && <Spinner size="sm" aria-label="Loading settings activity" />}
      {entries?.length === 0 && !failed && <Text fontSize="sm">No settings changes recorded yet.</Text>}
      {!!entries?.length && (
        <Box as="ul" m={0} listStyleType="none">
          {entries.map(({ id, event, actor, timestamp }) => (
            <Grid
              as="li"
              key={id}
              templateColumns={{ base: "1fr", sm: "minmax(0, 2fr) minmax(0, 1fr) auto" }}
              gap={{ base: 1, sm: 3 }}
              alignItems="baseline"
              borderTopWidth="1px"
              py={2}
              fontSize="sm"
            >
              <Text fontWeight="semibold">{event}</Text>
              <Text overflowWrap="anywhere">{actor ?? "Account unavailable"}</Text>
              <Text as="time" dateTime={timestamp} color="var(--app-text-secondary)">
                {dateTime.format(new Date(timestamp))}
              </Text>
            </Grid>
          ))}
        </Box>
      )}
    </FormCard>
  );
}
