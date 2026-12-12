import { useEffect, useState } from "react";
import { Box } from "@chakra-ui/react";
import { Alert, PageNavigation, TableLoader, Text } from "../../../components/common";
import { spacing } from "../../../styles/common/spacing";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import AuditHeader from "./shared/AuditHeader";
import AuditLogs from "./audit-logs/AuditLogs";
import LoginHistory from "./login-history/LoginHistory";
import UserSessions from "./user-sessions/UserSessions";
import LockedAccounts from "./locked-accounts/LockedAccounts";
import SecurityReports from "./security-reports/SecurityReports";

const sections = {
  "audit-logs": { Page: AuditLogs, endpoint: ENDPOINTS.PLATFORM_SETTINGS_ACTIVITY },
  "login-logs": { Page: LoginHistory },
  "user-sessions": { Page: UserSessions, endpoint: ENDPOINTS.RETAILERS_FILTER },
  "locked-accounts": { Page: LockedAccounts },
  "security-reports": { Page: SecurityReports, endpoint: ENDPOINTS.PLATFORM_SETTINGS_ACTIVITY },
};

export default function AuditSecurity({ section, title }) {
  const { Page, endpoint } = sections[section];
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({});
  const { rows, refreshed, failed } = result;
  const loading = endpoint && result.version !== version;

  useEffect(() => {
    if (!endpoint) return;
    const controller = new AbortController();
    api.get(endpoint, { signal: controller.signal }).then(({ data }) => {
      if (!Array.isArray(data.data)) throw new Error("Invalid record list");
      if (!controller.signal.aborted) setResult({ rows: data.data, refreshed: new Date(), version });
    }).catch(() => {
      if (!controller.signal.aborted) setResult(previous => ({ ...previous, failed: true, version }));
    });
    return () => controller.abort();
  }, [endpoint, version]);

  const header = {
    title, section, loading, failed,
    refresh: endpoint ? () => setVersion(v => v + 1) : undefined,
  };
  const activity = endpoint === ENDPOINTS.PLATFORM_SETTINGS_ACTIVITY;
  const notice = (
    <>
      {!activity && refreshed && <Text variant="muted" mb={spacing.md} role="status">
        Last refreshed {refreshed.toLocaleString()}
      </Text>}
      {failed && !loading && <Alert status="error" mb={spacing.md}>
        {rows ? "Refresh failed. Showing the last successful results." : "Could not load records. Please retry."}
      </Alert>}
    </>
  );

  return (
    <Box>
      <PageNavigation fallback={section === "audit-logs" ? "/dashboard" : "/audit/logs"} />
      {activity && rows ? (
        <Page rows={rows} refreshed={refreshed} header={header} notice={notice} />
      ) : (
        <>
          <AuditHeader {...header} />
          {notice}
          {loading && <Box role="status" aria-label="Loading records"><TableLoader rows={4} /></Box>}
          {(!endpoint || rows) && <Page rows={rows} />}
        </>
      )}
    </Box>
  );
}
