import { useState } from "react";
import {
  Button,
  Grid,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Text,
  useToast,
} from "@chakra-ui/react";
import { TextInput } from "../../../../components/common";
import { updateRetailer } from "../../../../services/platform-owner/retailerAPI";
import { colors } from "../../../../styles/common/colors";
import {
  modalBody,
  modalCloseButton,
  modalContent,
  modalFooter,
  modalHeader,
  modalOverlay,
} from "../../../../styles/components/modal";

const RetailerEditModal = ({ retailer, onClose, onSaved }) => {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(() => ({
    name: retailer.name || "",
    owner_name: retailer.owner_name || "",
    mobile: retailer.mobile || "",
    email: retailer.email || "",
  }));

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await updateRetailer(retailer.id, form);
      toast({
        position: "top-right",
        title: "Retailer updated",
        description: `${retailer.name} details were saved successfully.`,
        status: "success",
        duration: 3000,
        isClosable: true,
      });
      await onSaved();
      onClose();
    } catch (error) {
      const details = error?.response?.data;
      const fieldErrors = details && typeof details === "object"
        ? Object.entries(details)
            .map(([field, messages]) => `${field}: ${Array.isArray(messages) ? messages.join(", ") : messages}`)
            .join(" ")
        : "";
      toast({
        position: "top-right",
        title: "Could not update retailer",
        description:
          details?.message || details?.error || fieldErrors || "Please check the details and try again.",
        status: "error",
        duration: 4500,
        isClosable: true,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={saving ? () => {} : onClose} size="xl" isCentered>
      <ModalOverlay sx={modalOverlay} />
      <ModalContent sx={modalContent}>
        <ModalHeader sx={modalHeader}>Edit Retailer</ModalHeader>
        <ModalCloseButton sx={modalCloseButton} isDisabled={saving} />
        <form onSubmit={handleSubmit}>
          <ModalBody sx={modalBody}>
            <Text mb={4} color={colors.textSecondary} fontSize="sm">
              Update the retailer’s account and contact information.
            </Text>
            <Grid templateColumns={{ base: "1fr", sm: "repeat(2, 1fr)" }} gap={4}>
              <TextInput
                label="Retailer Name"
                name="name"
                value={form.name}
                onChange={handleChange}
                isRequired
              />
              <TextInput
                label="Owner Name"
                name="owner_name"
                value={form.owner_name}
                onChange={handleChange}
                isRequired
              />
              <TextInput
                label="Mobile Number"
                name="mobile"
                value={form.mobile}
                onChange={handleChange}
                maxLength={15}
                isRequired
              />
              <TextInput
                label="Email Address"
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                isRequired
              />
            </Grid>
          </ModalBody>
          <ModalFooter sx={modalFooter}>
            <Button variant="ghost" onClick={onClose} isDisabled={saving}>
              Cancel
            </Button>
            <Button type="submit" colorScheme="teal" isLoading={saving}>
              Save Changes
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
};

export default RetailerEditModal;
