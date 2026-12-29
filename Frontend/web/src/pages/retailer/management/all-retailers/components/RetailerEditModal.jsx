import ResponsiveModalContent from "../../../../../components/common/modal/ResponsiveModalContent";
import { useState } from "react";
import {
  Button,
  Grid,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Text,
  useToast,
} from "@chakra-ui/react";
import { TextInput } from "../../../../../components/common";
import { updateRetailer } from "../../shared/retailerAPI";
import { colors } from "../../../../../styles/common/colors";
import {
  modalBody,
  modalCloseButton,
  modalFooter,
  modalHeader,
  modalOverlay,
} from "../../../../../styles/components/modal";

const RetailerEditModal = ({ modal, onSaved }) => {
  const toast = useToast();
  const { retailer, saving, cancel: onClose } = modal;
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
    if (!modal.submit()) return;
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
      modal.success();
    } catch (error) {
      modal.failure();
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
    }
  };

  return (
    <Modal isOpen onClose={saving ? () => {} : onClose} size="xl" isCentered scrollBehavior="inside">
      <ModalOverlay sx={modalOverlay} />
      <ResponsiveModalContent as="form" onSubmit={handleSubmit}>
        <ModalHeader sx={modalHeader}>Edit Retailer</ModalHeader>
        <ModalCloseButton sx={modalCloseButton} isDisabled={saving} />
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
          <Button type="button" variant="ghost" onClick={onClose} isDisabled={saving}>
            Cancel
          </Button>
          <Button type="submit" colorScheme="teal" isLoading={saving}>
            Save Changes
          </Button>
        </ModalFooter>
      </ResponsiveModalContent>
    </Modal>
  );
};

export default RetailerEditModal;
