import { Flex } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { BaseButton } from "../../../components/common";
import { retail, owner } from "./catalog";
import useAuth from "../../../hooks/useAuth";

export default function InsightLinks({ sections }) {
  const { role } = useAuth();
  const reports = role === "superadmin" ? { ...retail, ...owner } : retail;
  return (
    <Flex gap={2} wrap="wrap" mb={4}>
      {sections.filter(key => reports[key]).map(key => (
        <BaseButton key={key} as={Link} variant="outline" size="sm" to={"/insights?section=" + key}>
          {reports[key][0]}
        </BaseButton>
      ))}
    </Flex>
  );
}
