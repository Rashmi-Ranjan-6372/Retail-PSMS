import { Box, Button, Flex, Modal, ModalBody, ModalContent, Stack, Text } from "@chakra-ui/react";
import { TextInput } from "../../../components/common";
import { money } from "../../shared/reports/metrics";
import { colors } from "../../../styles/common/colors";

export function PosScreen({ full, exit, children }) {
  if (!full) return <Box minW={0}>{children}</Box>;
  return <Modal isOpen size="full" onClose={exit} motionPreset="none" scrollBehavior="inside">
    <ModalContent aria-label="Full-screen billing" m={0} rounded="none" h="100dvh" maxH="100dvh" bg={colors.background}>
      <ModalBody p={{ base: 3, md: 6 }}>{children}</ModalBody>
    </ModalContent>
  </Modal>;
}

export function CashCalculator({ amount, cash, setCash }) {
  const received = Math.round(Number(cash) * 100);
  const change = received - Math.round(amount * 100);
  return <Stack spacing={2} borderTopWidth="1px" pt={3}>
    <Text fontWeight="bold">Cash to collect · {money(amount)}</Text>
    <TextInput label="Cash received (₹)" type="number" min={0} step="0.01" isRequired={false}
      value={cash} onChange={event => setCash(event.target.value)}
      onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} />
    <Flex gap={2} wrap="wrap">
      {[10, 20, 50, 100, 200, 500].map(note =>
        <Button key={note} size="sm" type="button" onClick={() => setCash(String((received + note * 100) / 100))}>
          +₹{note}
        </Button>)}
      <Button size="sm" type="button" onClick={() => setCash(amount.toFixed(2))}>Exact</Button>
      <Button size="sm" type="button" variant="ghost" onClick={() => setCash("")}>Clear</Button>
    </Flex>
    {cash !== "" && <Text role="status" fontWeight="bold" color={change < 0 ? "danger" : "success"}>
      {change < 0 ? "Short by" : "Return change"} {money(Math.abs(change) / 100)}
    </Text>}
  </Stack>;
}

