import { useState } from "react";
import { FaSignOutAlt } from "react-icons/fa";
import { Box, Flex, useToast } from "@chakra-ui/react";
import { BaseButton, ConfirmModal, FilterSection, SelectInput, Text } from "../../../../components/common";
import { spacing } from "../../../../styles/common/spacing";
import { dangerButton } from "../../../../styles/components/buttons";
import api from "../../../../api/api";
import { ENDPOINTS } from "../../../../api/endpoints";

function retailerLabel(row) {
  return row.email ? `${row.name} (${row.email})` : row.name;
}

export default function UserSessions({ rows }) {
  const [id, setId] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const retailer = rows.find(row => String(row.id) === id);

  async function signOut() {
    if (!retailer || busy) return;
    setBusy(true);
    try {
      const { data } = await api.post(ENDPOINTS.LOGOUT_ALL, { retailer_id: retailer.id });
      if (!data.success) throw new Error();
      toast({ title: data.message, status: "success" });
      setId("");
    } catch {
      toast({ title: "Could not confirm sign-out. Check before retrying.", status: "error" });
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }

  return (
    <>
      <FilterSection activeFilterCount={id ? 1 : 0} onReset={() => setId("")} mb={spacing.xl}>
        <Flex gap={spacing.md} direction={{ base: "column", md: "row" }}>
          <Box flex="1" minW="0">
            <SelectInput label="Retailer" placeholder={rows.length ? "Select a retailer" : "No retailers available"}
              value={id} isDisabled={!rows.length || busy} onChange={e => setId(e.target.value)}>
              {rows.map(row => <option key={row.id} value={row.id}>{retailerLabel(row)}</option>)}
            </SelectInput>
          </Box>
          <BaseButton leftIcon={<FaSignOutAlt />} styles={dangerButton}
            sx={{ width: { base: "100%", md: "auto" } }} isDisabled={!retailer || busy} onClick={() => setConfirm(true)}>
            Sign out all retailer users
          </BaseButton>
        </Flex>
      </FilterSection>
      <Text variant="muted">Sign-out affects all users and devices across every branch of the selected retailer. Individual sessions are unavailable.</Text>
      <ConfirmModal isOpen={confirm} onClose={() => !busy && setConfirm(false)}
        onConfirm={signOut} isLoading={busy} isDestructive confirmText="Sign out all users"
        title="Sign out all retailer users?"
        message={`Everyone at ${retailer ? retailerLabel(retailer) : ""} will need to sign in again on every device across all branches.`} />
    </>
  );
}

