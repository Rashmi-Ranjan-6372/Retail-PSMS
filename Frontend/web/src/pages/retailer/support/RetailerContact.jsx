import ContactLink from "../../shared/records/ContactLink";
import { Stack } from "@chakra-ui/react";
import { Text } from "../../../components/common";
import { spacing } from "../../../styles/common/spacing";

export default function RetailerContact({ ticket, contacts, detail = false }) {
  const contact = detail ? contacts?.byId.get(ticket.retailer) : contacts?.byName.get(ticket.retailer_name);
  const phone = contact?.mobile?.trim();
  const email = contact?.email?.trim();
  const unavailable = !detail && contact === null ? "View ticket for contact" : "Contact unavailable";
  return (
    <Stack spacing={spacing.xs} whiteSpace="normal" overflowWrap="anywhere" minW={detail ? 0 : "12rem"}>
      <Text fontWeight="semibold">{ticket.retailer_name || "Retailer unavailable"}</Text>
      {ticket.branch_name && <Text variant="muted">Branch · {ticket.branch_name}</Text>}
      {detail && contact?.owner && <Text variant="muted">Owner · {contact.owner}</Text>}
      {!phone && !email && <Text variant="muted">{contacts === undefined ? "Loading contact…" : unavailable}</Text>}
      <ContactLink type="phone" value={phone} />
      <ContactLink type="email" value={email} />
    </Stack>
  );
}
