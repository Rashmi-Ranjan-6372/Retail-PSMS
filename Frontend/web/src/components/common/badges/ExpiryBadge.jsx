import { expiryBadge } from "../../../styles/components/badges";
import { Badge } from "@chakra-ui/react";

export default function ExpiryBadge({ days, limit = 30 }) {
  if (!Number.isFinite(days) || days > limit) return null;
  return (
    <Badge colorScheme={days < 0 ? "red" : "orange"} sx={expiryBadge}>
      {days < 0 ? "Expired" : days === 0 ? "Expires today" : days === 1 ? "1 day left" : days + " days left"}
    </Badge>
  );
}
