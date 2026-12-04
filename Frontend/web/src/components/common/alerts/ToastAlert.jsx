import { Box, Flex, Text, IconButton } from "@chakra-ui/react";
import { CloseIcon } from "@chakra-ui/icons";

import {
  successToast,
  errorToast,
  warningToast,
  infoToast,
  alertTitle,
  alertDescription,
} from "../../../styles/components/alerts";

const variants = {
  success: successToast,
  error: errorToast,
  warning: warningToast,
  info: infoToast,
};

const ToastAlert = ({
  status = "success",
  title,
  description,
  onClose,
  sx = {},
  ...props
}) => {
  const toastStyle = variants[status] || successToast;

  return (
    <Flex
      justify="space-between"
      align="flex-start"
      gap={3}
      sx={{
        ...toastStyle,
        ...sx,
      }}
      {...props}
    >
      <Box flex="1">
        {title && <Text sx={alertTitle}>{title}</Text>}

        {description && <Text sx={alertDescription}>{description}</Text>}
      </Box>

      {onClose && (
        <IconButton
          aria-label="Close notification"
          icon={<CloseIcon boxSize={3} />}
          size="sm"
          variant="ghost"
          color="inherit"
          onClick={onClose}
        />
      )}
    </Flex>
  );
};

export default ToastAlert;
