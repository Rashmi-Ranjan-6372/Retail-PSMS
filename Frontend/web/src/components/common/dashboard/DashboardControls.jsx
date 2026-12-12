import { Button, Flex } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { FaRedo } from "react-icons/fa";
import Text from "../typography/Text";
import { panels } from "../../../styles/components/layout/dashboardPanels";
import { spacing } from "../../../styles/common/spacing";

export function PanelLink({ to, children = "View report" }) {
  return <Button as={Link} to={to} size="sm" colorScheme="teal" variant="link">{children}</Button>;
}

export function RefreshButton({ loading, onClick, children = "Refresh" }) {
  return (
    <Button leftIcon={<FaRedo />} variant="outline" colorScheme="teal" isLoading={loading} onClick={onClick}>
      {children}
    </Button>
  );
}

export function PanelRow({ to, label, value }) {
  return (
    <Flex as={to ? Link : undefined} to={to} sx={panels.row} _hover={to ? { textDecoration: "underline" } : undefined}>
      <Text variant={to ? "muted" : "body"}>{label}</Text>
      {typeof value === "object" && value !== null ? value : <Text sx={panels.value}>{value ?? "—"}</Text>}
    </Flex>
  );
}

export function FilterButtons({ label, options, value, onChange }) {
  return (
    <Flex role="group" aria-label={label} gap={spacing.sm} mb={spacing.md} wrap="wrap">
      {options.map(option => (
        <Button key={option.value} colorScheme="teal" size="sm" variant={value === option.value ? "solid" : "outline"}
          aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
          {option.label}
        </Button>
      ))}
    </Flex>
  );
}
