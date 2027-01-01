import { Badge, Flex, Text } from "@chakra-ui/react";
import { FiMapPin } from "react-icons/fi";

export default function PickLocations({ picks, unit, label = "Pick" }) {
  if (!picks?.length) return null;
  return <Flex gap={2} align="center" wrap="wrap" w="full" mt={1} fontSize="xs">
    <Flex align="center" gap={1}><FiMapPin /><Text fontWeight="semibold">{label}</Text></Flex>
    {picks.map(({ code, qty }) => <Badge key={code ?? "unassigned"} colorScheme={code ? "teal" : "orange"}
      textTransform="none" px={2} py={1} rounded="md" whiteSpace="normal" overflowWrap="anywhere">
      {code || "Unassigned"} · {qty} {unit}{qty !== 1 && "s"}
    </Badge>)}
  </Flex>;
}
