import { Grid, Stack, Text } from "@chakra-ui/react";
import { FaKeyboard, FaQrcode } from "react-icons/fa";
import { OutlineButton } from "../../../components/common/buttons";
import { choiceButton } from "../../../styles/components/buttons";
import { fieldGrid } from "../../../styles/components/forms";

export default function EntryChoices({ onSelect, sale = false }) {
  return <Stack spacing={4}>
    <Text>{"How would you like to " + (sale ? "create the bill?" : "receive stock?")}</Text>
    <Grid {...fieldGrid}>
      <OutlineButton type="button" sx={choiceButton}
        onClick={() => onSelect("manual")}>
        <Stack align="start" textAlign="left" whiteSpace="normal">
          <FaKeyboard size={24} />
          <Text fontSize="lg">Manual</Text>
          <Text fontWeight="normal" lineHeight="tall">{sale ? "Select products and enter quantities in the sale form." : "Enter supplier details and products in a form."}</Text>
        </Stack>
      </OutlineButton>
      <OutlineButton type="button" sx={choiceButton}
        onClick={() => onSelect("automatic")}>
        <Stack align="start" textAlign="left" whiteSpace="normal">
          <FaQrcode size={24} />
          <Text fontSize="lg">Automatic</Text>
          <Text fontWeight="normal" lineHeight="tall">{sale ? "Scan a QR code or upload a prescription to check stock and prepare the bill." : "Scan a QR code with your phone and photograph the bill."}</Text>
        </Stack>
      </OutlineButton>
    </Grid>
  </Stack>;
}
