import { Box } from "@chakra-ui/react";
import { dueAmount } from "../../../styles/common/typography";
import { money } from "../../../utils/reporting";

export default function DueAmount({ amount }) {
  if (amount == null || !Number.isFinite(Number(amount))) return "—";
  return (
    <Box as="span" sx={dueAmount(Number(amount) === 0)}>
      {money(amount)}
    </Box>
  );
}
