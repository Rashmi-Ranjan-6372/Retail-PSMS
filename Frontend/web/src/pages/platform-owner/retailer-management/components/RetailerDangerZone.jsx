import { useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Button, Checkbox, Flex, Heading, Stack, Text, useToast } from "@chakra-ui/react";

import FormCard from "../../../../components/common/cards/FormCard";
import { TextInput } from "../../../../components/common/inputs";
import AppModal from "../../../../components/common/modal/AppModal";
import { deleteRetailer } from "../../../../services/platform-owner/retailerAPI";
import { colors } from "../../../../styles/common/colors";

export default function RetailerDangerZone({ retailer }) {
  const navigate = useNavigate();
  const toast = useToast();
  const formId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [confirmationName, setConfirmationName] = useState("");
  const [purgeConfirmed, setPurgeConfirmed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const canDelete = purgeConfirmed && confirmationName.trim() === retailer.name.trim();

  function close() {
    if (deleting) return;
    setIsOpen(false);
    setConfirmationName("");
    setPurgeConfirmed(false);
  }

  async function submit(event) {
    event.preventDefault();
    if (!canDelete || deleting) return;

    setDeleting(true);
    try {
      await deleteRetailer(retailer.id, confirmationName.trim(), purgeConfirmed);
      toast({ title: "Retailer permanently deleted", description: retailer.name, status: "success" });
      navigate("/retailers", { replace: true });
    } catch (error) {
      toast({
        title: "Could not delete retailer",
        description: error.response?.data?.error || error.response?.data?.detail || "Please try again.",
        status: "error",
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <FormCard as="section" aria-label="Danger Zone" sx={{ mt: 4, p: 4, borderColor: colors.danger }}>
        <Flex align="center" justify="space-between" wrap="wrap" gap={3}>
          <Box>
            <Heading as="h2" size="sm" mb={1}>Danger Zone</Heading>
            <Text fontSize="sm">Permanently delete this inactive retailer and its linked business records.</Text>
          </Box>
          <Button size="sm" variant="outline" colorScheme="red" onClick={() => setIsOpen(true)}>
            Permanently delete retailer
          </Button>
        </Flex>
      </FormCard>
      {isOpen && (
        <AppModal isOpen onClose={close} title="Permanently delete retailer"
          footer={(
            <Flex gap={2} wrap="wrap">
              <Button type="button" variant="outline" onClick={close} isDisabled={deleting}>Cancel</Button>
              <Button type="submit" form={formId} colorScheme="red" isDisabled={!canDelete} isLoading={deleting}>
                Permanently delete
              </Button>
            </Flex>
          )}
        >
          <Stack as="form" id={formId} onSubmit={submit} spacing={4}>
            <Text fontSize="sm">
              Enter <strong>{retailer.name}</strong> (ID {retailer.id}) to confirm. This deletes linked
              subscriptions, payment history, branches, users, and business records from the database.
            </Text>
            <TextInput label="Retype retailer name" value={confirmationName} autoComplete="off" isRequired
              isDisabled={deleting} onChange={(event) => setConfirmationName(event.target.value)} />
            <Checkbox isChecked={purgeConfirmed} isDisabled={deleting}
              onChange={(event) => setPurgeConfirmed(event.target.checked)}>
              I understand these records will be permanently deleted.
            </Checkbox>
          </Stack>
        </AppModal>
      )}
    </>
  );
}
