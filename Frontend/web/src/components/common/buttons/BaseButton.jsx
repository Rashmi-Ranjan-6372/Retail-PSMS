import { Button } from "@chakra-ui/react";

const BaseButton = ({ children, styles, sx, ...props }) => {
  return (
    <Button
      sx={{
        ...styles,
        ...sx,
      }}
      {...props}
    >
      {children}
    </Button>
  );
};

export default BaseButton;
