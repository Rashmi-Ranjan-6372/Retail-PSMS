import { Badge } from "@chakra-ui/react";
import { notificationBadge } from "../../../styles/components/badges";

const NotificationBadge = ({ count = 0, max = 99, sx = {}, ...props }) => {
  const numericCount = Number(count);

  if (!Number.isFinite(numericCount) || numericCount <= 0) {
    return null;
  }

  return (
    <Badge
      sx={{
        ...notificationBadge,
        ...sx,
      }}
      {...props}
    >
      {numericCount > max ? `${max}+` : numericCount}
    </Badge>
  );
};

export default NotificationBadge;
