import { Box } from "@chakra-ui/react";

const BaseCard = ({ children, styles = {}, sx = {}, ...props }) => {
  return (
    <Box
      sx={{
        ...styles,
        ...sx,
      }}
      {...props}
    >
      {children}
    </Box>
  );
};

export default BaseCard;
