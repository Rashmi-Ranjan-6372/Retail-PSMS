import { CopyIcon } from "@chakra-ui/icons";
import {
  HStack,
  Icon,
  IconButton,
  Link,
  Tooltip,
  useToast,
} from "@chakra-ui/react";
import { FaEnvelope, FaPhoneAlt } from "react-icons/fa";
import { colors } from "../../../styles/common/colors";

export default function ContactLink({ type, value }) {
  const toast = useToast();
  const contact = value?.trim();
  if (!contact) return null;

  const email = type === "email";
  const href = email
    ? `mailto:${encodeURIComponent(contact).replace("%40", "@")}`
    : `tel:${contact.replace(/[^+0-9]/g, "")}`;
  const label = email ? `Compose email to ${contact}` : `Call ${contact}`;

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(contact);
      toast({
        status: "success",
        title: "Email copied",
        duration: 1800,
        position: "top-right",
      });
    } catch {
      toast({
        status: "error",
        title: "Could not copy email",
        description: "Select the address and copy it manually.",
      });
    }
  }

  const link = (
    <Link
      minW={0}
      href={href}
      title={label}
      aria-label={label}
      display="flex"
      alignItems="center"
      gap={2}
      color={colors.primaryDark}
      _dark={{ color: "teal.200" }}
      fontSize="sm"
      fontWeight="600"
      whiteSpace="normal"
      overflowWrap="anywhere"
      py={1}
    >
      <Icon
        as={email ? FaEnvelope : FaPhoneAlt}
        aria-hidden="true"
        flexShrink={0}
      />
      {contact}
    </Link>
  );

  if (!email) return link;

  return (
    <HStack spacing={1} minW={0}>
      {link}
      <Tooltip label="Copy email" hasArrow>
        <IconButton
          type="button"
          icon={<CopyIcon />}
          aria-label={`Copy ${contact}`}
          variant="ghost"
          size="xs"
          color={colors.primary}
          _dark={{ color: "teal.100" }}
          flexShrink={0}
          onClick={copyEmail}
        />
      </Tooltip>
    </HStack>
  );
}
