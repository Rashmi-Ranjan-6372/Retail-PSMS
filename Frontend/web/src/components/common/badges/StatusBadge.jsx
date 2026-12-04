import { Badge } from "@chakra-ui/react";

import {
  activeBadge,
  inactiveBadge,
  successBadge,
  dangerBadge,
  warningBadge,
  infoBadge,
} from "../../../styles/components/badges";

const statusStyles = {
  active: activeBadge,
  inactive: inactiveBadge,
  success: successBadge,
  error: dangerBadge,
  danger: dangerBadge,
  warning: warningBadge,
  info: infoBadge,
};

const StatusBadge = ({ status = "", children, sx = {}, ...props }) => {
  const value = String(status).toLowerCase();
  const badgeStyle = statusStyles[value] || infoBadge;

  return (
    <Badge
      sx={{
        ...badgeStyle,
        ...sx,
      }}
      {...props}
    >
      {children ?? status}
    </Badge>
  );
};

export default StatusBadge;
