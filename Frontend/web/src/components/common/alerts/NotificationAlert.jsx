import { Box, Flex, Text, Icon } from "@chakra-ui/react";

import {
  notification,
  alertTitle,
  alertDescription,
} from "../../../styles/components/alerts";

const NotificationAlert = ({ icon, title, message, sx = {}, ...props }) => {
  return (
    <Flex
      align="flex-start"
      gap={3}
      sx={{
        ...notification,
        ...sx,
      }}
      {...props}
    >
      {icon && <Icon as={icon} boxSize={5} mt="2px" />}

      <Box flex="1">
        {title && <Text sx={alertTitle}>{title}</Text>}

        {message && <Text sx={alertDescription}>{message}</Text>}
      </Box>
    </Flex>
  );
};

export default NotificationAlert;
