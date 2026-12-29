import { Flex, Icon } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { BaseButton } from "../../../components/common";
import { retail, owner } from "./catalog";
import useAuth from "../../../hooks/useAuth";

export default function InsightLinks({ sections, icons }) {
  const { role } = useAuth();
  const reports = role === "superadmin" ? { ...retail, ...owner } : retail;
  return (
    <Flex gap={2} wrap="wrap" mb={4}>
      {sections.filter(key => reports[key]).map(key => (
        <BaseButton key={key} as={Link} variant="outline" size="sm" to={"/insights?section=" + key}
          {...(icons?.[key] && {
            leftIcon: <Icon as={icons[key]} />, flex: "1 1 10rem", rounded: "xl", fontSize: "xs",
            whiteSpace: "normal", h: "auto", py: 2.5, colorScheme: "teal",
          })}>
          {reports[key][0]}
        </BaseButton>
      ))}
    </Flex>
  );
}
