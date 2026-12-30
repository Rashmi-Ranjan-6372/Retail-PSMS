import { Box, Heading, Text } from "@chakra-ui/react";

import {
  emptyState,
  emptyStateIcon,
  emptyStateTitle,
  emptyStateDescription,
  emptyStateActions,
} from "../../../styles/components/emptyState";

import { emptyStateCard } from "../../../styles/components/cards";

function EmptyIllustration() {
  return (
    <svg viewBox="0 0 80 64" width="80" height="64" fill="none" aria-hidden="true">
      <ellipse cx="40" cy="59" rx="31" ry="4" fill="currentColor" opacity=".1" />
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
        <rect x="15" y="8" width="40" height="45" rx="6" fill="var(--app-surface)" />
        <path d="M24 19h22M24 27h14M24 35h8" opacity=".65" />
        <circle cx="50" cy="39" r="12" fill="var(--app-primary-bg)" />
        <path d="m59 48 9 9" strokeWidth="5" />
      </g>
    </svg>
  );
}

const EmptyState = ({
  title = "No Data Found",
  description = "There is nothing to display at the moment.",
  icon = <EmptyIllustration />,
  compact = false,
  action = null,
}) => {
  if (compact) return (
    <Box display="grid" justifyItems="center" gap={2} color="var(--app-text-secondary)">
      <Box color="var(--app-text-accent, #0f766e)">{icon}</Box>
      {title}
      {action}
    </Box>
  );

  return (
    <Box sx={emptyState}>
      <Box sx={emptyStateCard}>
        <Box sx={emptyStateIcon} w="fit-content" mx="auto">{icon}</Box>

        <Heading as="h3" sx={emptyStateTitle}>
          {title}
        </Heading>

        <Text sx={emptyStateDescription}>{description}</Text>

        {action && <Box sx={emptyStateActions}>{action}</Box>}
      </Box>
    </Box>
  );
};

export default EmptyState;
