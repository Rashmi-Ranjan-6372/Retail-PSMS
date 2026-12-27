import { useEffect, useState } from "react";
import { Stack } from "@chakra-ui/react";
import { FaUser } from "react-icons/fa";
import {
  Alert,
  DashboardPanel,
  PanelRow,
  RefreshButton,
  TableLoader,
} from "../../../components/common";
import { spacing } from "../../../styles/common/spacing";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";

export default function MyProfile() {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({});
  const { user, failed } = result;
  const loading = version !== result.version;

  useEffect(() => {
    const controller = new AbortController();
    api
      .get(ENDPOINTS.PROFILE, { signal: controller.signal })
      .then(({ data }) => {
        if (!data.data) throw new Error("Missing profile");
        if (!controller.signal.aborted) setResult({ user: data.data, version });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ failed: true, version });
      });
    return () => controller.abort();
  }, [version]);

  return (
    <DashboardPanel
      title="Account details"
      icon={FaUser}
      action={
        <RefreshButton
          loading={loading}
          onClick={() => setVersion((v) => v + 1)}
        />
      }
    >
      {loading ? (
        <TableLoader rows={4} />
      ) : failed ? (
        <Alert status="error">Could not load your profile.</Alert>
      ) : (
        <Stack spacing={spacing.md} overflowWrap="anywhere">
          <PanelRow label="Username" value={user.username} />
          <PanelRow
            label="Role"
            value={user.role
              ?.replaceAll("_", " ")
              .replace(/\b\w/g, (c) => c.toUpperCase())}
          />
          <PanelRow label="Email" value={user.email || "—"} />
          <PanelRow label="Phone" value={user.phone || "—"} />
        </Stack>
      )}
    </DashboardPanel>
  );
}
