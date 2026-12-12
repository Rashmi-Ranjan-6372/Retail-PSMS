import { Box, Flex } from "@chakra-ui/react";
import InsightCard from "../cards/InsightCard";
import Heading from "../typography/Heading";
import { panels, tones } from "../../../styles/components/layout/dashboardPanels";

export function PanelIcon({ icon: Icon, color }) {
  return <Flex aria-hidden="true" sx={panels.icon} bg={color}><Icon size={17} /></Flex>;
}

export default function DashboardPanel({ tone = "teal", icon, title, action, children, area, fullWidth }) {
  const [accentColor, accentTint] = tones[tone];
  return (
    <InsightCard as="section" accentColor={accentColor} accentTint={accentTint}
      sx={{ ...panels.card, gridArea: area, gridColumn: fullWidth ? "1 / -1" : undefined }}>
      <Box sx={panels.content}>
        <Flex sx={panels.titleRow}>
          <Flex sx={panels.title}>
            {icon && <PanelIcon icon={icon} color={accentColor} />}
            <Heading as="h2" variant="card">{title}</Heading>
          </Flex>
          {action}
        </Flex>
        {children}
      </Box>
    </InsightCard>
  );
}
