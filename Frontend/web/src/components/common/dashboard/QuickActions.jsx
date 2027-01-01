import { SimpleGrid } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import FormCard from "../cards/FormCard";
import InsightCard from "../cards/InsightCard";
import Text from "../typography/Text";
import Heading from "../typography/Heading";
import { PanelIcon } from "./DashboardPanel";
import {
  panels,
  tones,
} from "../../../styles/components/layout/dashboardPanels";
import { spacing } from "../../../styles/common/spacing";

export default function QuickActions({
  actions,
  title = "Quick Actions",
  area,
}) {
  return (
    <FormCard
      as="nav"
      aria-label={title}
      sx={{ ...panels.navigation, gridArea: area }}
    >
      <Heading as="h2" variant="card" mb={spacing.md}>
        {title}
      </Heading>
      <SimpleGrid columns={{ base: 2, md: 3, lg: 2 }} gap={spacing.md} flex="1">
        {actions.map(
          ({ label, path, icon, tone = "teal", onClick, disabled }, index) => {
            const [accent, tint] = tones[tone];
            return (
              <InsightCard
                key={path || label}
                {...(onClick
                  ? { as: "button", type: "button", onClick, disabled }
                  : { as: Link, to: path })}
                _disabled={{ opacity: 0.55, cursor: "not-allowed" }}
                accentColor={accent}
                accentTint={tint}
                animationDelay={index * 35 + "ms"}
                sx={panels.shortcut}
                _focusVisible={{
                  outline: "3px solid",
                  outlineColor: accent,
                  outlineOffset: "2px",
                }}
              >
                <PanelIcon icon={icon} color={accent} />
                <Text sx={panels.shortcutLabel}>{label}</Text>
              </InsightCard>
            );
          },
        )}
      </SimpleGrid>
    </FormCard>
  );
}
