import ResponsiveModalContent from "./ResponsiveModalContent";
import {
  Modal,
  usePrefersReducedMotion,
  ModalOverlay,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalCloseButton,
} from "@chakra-ui/react";

import {
  modalOverlay,
  modalHeader,
  modalBody,
  modalFooter,
  modalCloseButton,
} from "../../../styles/components/modal";

const AppModal = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  size = "lg",
  gutter,
  closeOnOverlayClick = false,
  blurOverlay = true,
}) => {
  const reduced = usePrefersReducedMotion();
  return (
    <Modal
      motionPreset={reduced ? "none" : "scale"}
      isOpen={isOpen}
      onClose={onClose}
      size={size}
      scrollBehavior="inside"
      isCentered
      closeOnOverlayClick={closeOnOverlayClick}
    >
      <ModalOverlay sx={blurOverlay ? modalOverlay : { bg: modalOverlay.bg }} />

      <ResponsiveModalContent gutter={gutter}>
        <ModalHeader sx={modalHeader}>{title}</ModalHeader>

        <ModalCloseButton sx={modalCloseButton} />

        <ModalBody sx={modalBody}>{children}</ModalBody>

        {footer && <ModalFooter sx={modalFooter}>{footer}</ModalFooter>}
      </ResponsiveModalContent>
    </Modal>
  );
};

export default AppModal;
