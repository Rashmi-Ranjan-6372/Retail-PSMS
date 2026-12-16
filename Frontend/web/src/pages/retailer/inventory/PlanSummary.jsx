import { Alert, AlertIcon, Flex, Text } from "@chakra-ui/react";

export default function PlanSummary({ access, notice }) {
  return <>
    {access?.plan && (
      <Flex gap={4} wrap="wrap" align="center" mb={4} fontSize="sm">
        <Text fontWeight="bold">{access.plan} plan</Text>
        <Text>Branches {access.branches} / {access.max_branches || "Unlimited"}</Text>
        <Text>Products {access.products} / {access.max_products || "Unlimited"}</Text>
      </Flex>
    )}
    {notice && <Alert status="info" borderRadius="lg" mb={4}><AlertIcon />{notice}</Alert>}
  </>;
}
