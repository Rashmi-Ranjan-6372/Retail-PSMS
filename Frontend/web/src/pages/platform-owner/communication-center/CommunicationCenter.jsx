import { Box } from "@chakra-ui/react";
import { useLocation } from "react-router-dom";
import { Alert, PageHeader, PageNavigation, PanelLink } from "../../../components/common";
import { spacing } from "../../../styles/common/spacing";
import Announcements from "./announcements/Announcements";
import EmailBroadcast from "./email-broadcast/EmailBroadcast";
import CommunicationHistory from "./communication-history/CommunicationHistory";
import useCommunications from "./shared/useCommunications";

const sections = {
  announcements: [Announcements, "Prepare notices for all or selected retailers. In-app publishing is unavailable."],
  "email-broadcast": [EmailBroadcast, "Prepare a message and review recipients before opening your email app."],
  "communication-history": [CommunicationHistory, "Review saved drafts. Sent messages and delivery history are unavailable."],
};

export default function CommunicationCenter({ section }) {
  const store = useCommunications();
  const { state } = useLocation();
  const [Page, subtitle] = sections[section.id];
  const initial = store.drafts.find(row => row.key === state?.draft);
  return (
    <Box>
      <PageNavigation fallback={section.id === "announcements" ? "/dashboard" : "/communication/announcements"} />
      <PageHeader title={section.label} subtitle={subtitle}>
        {Page === CommunicationHistory
          ? <PanelLink to="/communication/announcements">New announcement</PanelLink>
          : <PanelLink to="/communication/history">Saved drafts</PanelLink>}
      </PageHeader>
      <Alert status={store.unavailable ? "error" : "info"} mb={spacing.lg}>
        {store.unavailable ? "Browser storage unavailable. Drafts cannot be loaded or saved."
          : "Drafts are stored only in this browser for your account. Saving a draft does not send it."}
      </Alert>
      <Page key={state?.draft} initial={initial} store={store} />
    </Box>
  );
}
