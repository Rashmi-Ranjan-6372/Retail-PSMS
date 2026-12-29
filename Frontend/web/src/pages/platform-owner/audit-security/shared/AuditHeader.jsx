import { RefreshButton } from "../../../../components/common/buttons/UtilityButtons";
import ReportHeader from "../../../../components/common/layout/ReportHeader";
import { Button } from "@chakra-ui/react";
import { FaFileExport, FaPrint } from "react-icons/fa";
import { downloadActivity } from "./activity";

const subtitles = {
  "audit-logs": "Review the latest five platform email and backup schedule events in local time.",
  "security-reports": "Summarize the latest five platform email and backup schedule events in local time.",
  "user-sessions": "Manage sign-out across a retailer’s branches and devices.",
  "login-logs": "Review successful and failed login attempts.",
  "locked-accounts": "Review account locks and expiration times.",
};

export default function AuditHeader({ title, section, refresh, loading, failed, matches }) {
  return (
    <ReportHeader title={title} subtitle={subtitles[section]}>
      {refresh && (
        <>
          {section === "security-reports" && (
            <Button leftIcon={<FaPrint />} variant="outline" colorScheme="teal"
              isDisabled={!matches?.length} onClick={() => window.print()}>Print Report</Button>
          )}
          {matches && (
            <Button leftIcon={<FaFileExport />} variant="outline" colorScheme="teal"
              isDisabled={!matches.length} onClick={() => downloadActivity(matches)}>Export CSV</Button>
          )}
          <RefreshButton loading={Boolean(loading)} onClick={refresh}>{failed ? "Retry" : "Refresh"}</RefreshButton>
        </>
      )}
    </ReportHeader>
  );
}
