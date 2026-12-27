import { useState } from "react";
import { Flex, Box, Stack } from "@chakra-ui/react";
import { AccentButton, Alert, SelectInput, TextInput } from "../../../components/common";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { errorText } from "../records/errorText";
import { formButton } from "../../../styles/components/buttons";

export default function InsightForm({ branch, section, onSaved, initialProduct = "" }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lost = section === "lost";
  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError("");
    try {
      await api.post(ENDPOINTS.INSIGHTS, { branch, action: section, ...values });
      form.reset();
      onSaved();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return <Stack as="form" onSubmit={save} spacing={3}>
    {error && <Alert status="error">{error}</Alert>}
    <Flex gap={4} wrap="wrap" align="center">
      {lost ? <>
        <Box flex="1 1 14rem"><TextInput name="product" label="Unavailable product" defaultValue={initialProduct} isRequired maxLength={160} /></Box>
        <Box w="9rem"><TextInput name="quantity" type="number" label="Quantity" defaultValue="1" min={1} isRequired /></Box>
        <Box w="9rem"><SelectInput name="unit" label="Unit" defaultValue="pack">
          <option value="pack">Pack</option><option value="piece">Piece</option>
        </SelectInput></Box>
      </> : ["sales", "profit"].map(key => (
        <Box key={key}><TextInput name={key} type="number" min={1} step="0.01" label={"Target " + key + " (₹)"} isRequired /></Box>
      ))}
      <AccentButton type="submit" sx={formButton} isLoading={busy}>{lost ? "Record demand" : "Save goals"}</AccentButton>
    </Flex>
  </Stack>;
}
