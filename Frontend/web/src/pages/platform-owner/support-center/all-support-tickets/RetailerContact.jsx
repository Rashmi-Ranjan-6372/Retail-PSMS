import { Flex, Stack } from "@chakra-ui/react";
import { FaEnvelope, FaPhoneAlt } from "react-icons/fa";
import { Text } from "../../../../components/common";
import { spacing } from "../../../../styles/common/spacing";
import { colors } from "../../../../styles/common/colors";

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
      {phone && (
        <Flex as="a" href={`tel:${phone.replace(/[^+0-9]/g, "")}`} align="center" gap={spacing.sm}
          color={colors.primary} fontSize="sm" _hover={{ textDecoration: "underline" }}>
          <FaPhoneAlt aria-hidden="true" />{phone}
        </Flex>
      )}
      {email && (
        <Flex as="a" href={`mailto:${encodeURIComponent(email).replace("%40", "@")}`} align="center" gap={spacing.sm}
          color={colors.primary} fontSize="sm" _hover={{ textDecoration: "underline" }}>
          <FaEnvelope aria-hidden="true" />{email}
        </Flex>
      )}
    </Stack>
  );
}
