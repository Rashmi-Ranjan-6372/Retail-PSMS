import { Text as ChakraText } from "@chakra-ui/react";

import { body, bodySmall, caption } from "../../../styles/common/typography";

const variants = {
  body,
  muted: bodySmall,
  small: caption,
};

const Text = ({ children, variant = "body", sx = {}, ...props }) => {
  return (
    <ChakraText
      sx={{
        ...(variants[variant] || body),
        ...sx,
      }}
      {...props}
    >
      {children}
    </ChakraText>
  );
};

export default Text;
