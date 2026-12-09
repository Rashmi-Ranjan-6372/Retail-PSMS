import { Button } from "@chakra-ui/react";

import AppModal from "./AppModal";

import {
  primaryButton,
  dangerButton,
  secondaryButton,
} from "../../../styles/components/buttons";

const ConfirmModal = ({
  isOpen,
  onClose,
  onConfirm,
  title = "Confirmation",
  message = "Are you sure?",
  confirmText = "Confirm",
  cancelText = "Cancel",
  isLoading = false,
  isDestructive = false,
}) => {
  const footer = (
    <>
      <Button sx={{ ...secondaryButton, width: "auto", minW: "96px", h: "40px" }} onClick={onClose}>
        {cancelText}
      </Button>

      <Button
        sx={{
          ...(isDestructive ? dangerButton : primaryButton),
          width: "auto",
          minW: "112px",
          h: "40px",
        }}
        onClick={onConfirm}
        isLoading={isLoading}
      >
        {confirmText}
      </Button>
    </>
  );

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      footer={footer}
      size="md"
    >
      {message}
    </AppModal>
  );
};

export default ConfirmModal;
