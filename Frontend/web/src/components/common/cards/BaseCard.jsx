import { Box } from "@chakra-ui/react";

const BaseCard = ({ children, styles = {}, sx = {}, ...props }) => {
  return (
    <Box
      data-page-card=""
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
