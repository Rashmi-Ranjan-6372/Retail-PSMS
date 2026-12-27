import { Flex, Text } from "@chakra-ui/react";
import { BsBell, BsCheck2All, BsCheckCircle, BsClock, BsEnvelope, BsGear } from "react-icons/bs";
import { Link } from "react-router-dom";
import { AccentButton, BaseButton, OutlineButton } from "../buttons";
import SummaryCards from "../dashboard/SummaryCards";
import PageHeader from "./PageHeader";
import { panels } from "../../../styles/components/layout/dashboardPanels";

export default function NotificationHeader({ summary, compact, canMarkAll, busy, onRead }) {
  const ReadButton = compact ? BaseButton : AccentButton;
  const markAll = canMarkAll && (
    <ReadButton leftIcon={<BsCheck2All />} size={compact ? "xs" : "sm"}
      variant={compact ? "ghost" : "solid"} isDisabled={!summary.unread_count || busy} onClick={onRead}>
      Mark all as read
    </ReadButton>
  );

  if (compact) return (
    <Flex align="center" justify="space-between" gap={2} wrap="wrap">
      <Text fontWeight="semibold">Notifications</Text>
      {markAll}
    </Flex>
  );

  const stats = [
    ["Inbox", summary.total ?? "—"],
    ["Unread", summary.unread_count ?? "—"],
    ["Pending", summary.pending ?? "—"],
    ["Resolved", summary.resolved ?? "—"],
  ];
  return (
    <>
      <PageHeader title="Notifications" mb={0} subtitle={summary.quiet && "Do Not Disturb is on"}>
        <OutlineButton as={Link} to="/account/notifications" sx={panels.headerButton} leftIcon={<BsGear />}>
          Preferences
        </OutlineButton>
        {markAll}
      </PageHeader>
      <SummaryCards
        stats={stats}
        icons={[BsBell, BsEnvelope, BsClock, BsCheckCircle]}
        columns={{ base: 2, lg: 4 }}
        mb={0}
      />
    </>
  );
}
