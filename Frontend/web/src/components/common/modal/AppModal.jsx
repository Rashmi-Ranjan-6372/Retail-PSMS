import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalCloseButton,
} from "@chakra-ui/react";

import {
  modalOverlay,
  modalContent,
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
  gutter = modalContent["--modal-gutter"],
  closeOnOverlayClick = false,
  blurOverlay = true,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size={size}
      scrollBehavior="inside"
      isCentered
      closeOnOverlayClick={closeOnOverlayClick}
    >
      <ModalOverlay sx={blurOverlay ? modalOverlay : { bg: modalOverlay.bg }} />

      <ModalContent sx={{ ...modalContent, "--modal-gutter": gutter }}>
        <ModalHeader sx={modalHeader}>{title}</ModalHeader>

        <ModalCloseButton sx={modalCloseButton} />

        <ModalBody sx={modalBody}>{children}</ModalBody>

        {footer && <ModalFooter sx={modalFooter}>{footer}</ModalFooter>}
      </ModalContent>
    </Modal>
  );
};

export default AppModal;
