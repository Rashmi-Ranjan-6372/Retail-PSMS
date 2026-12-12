import { Button, Flex } from "@chakra-ui/react";
import { FaFileExport, FaPrint, FaRedo } from "react-icons/fa";
import { PageHeader } from "../../../../components/common";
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
    <PageHeader title={title} subtitle={subtitles[section]}>
      {refresh && (
        <Flex gap={3} wrap="wrap" justify={{ base: "flex-start", lg: "flex-end" }}>
          {section === "security-reports" && (
            <Button leftIcon={<FaPrint />} variant="outline" colorScheme="teal"
              isDisabled={!matches?.length} onClick={() => window.print()}>Print Report</Button>
          )}
          {matches && (
            <Button leftIcon={<FaFileExport />} variant="outline" colorScheme="teal"
              isDisabled={!matches.length} onClick={() => downloadActivity(matches)}>Export CSV</Button>
          )}
          <Button leftIcon={<FaRedo />} variant="outline" colorScheme="teal"
            isLoading={Boolean(loading)} onClick={refresh}>{failed ? "Retry" : "Refresh"}</Button>
        </Flex>
      )}
    </PageHeader>
  );
}
