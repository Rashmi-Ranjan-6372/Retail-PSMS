import { Input } from "@chakra-ui/react";

const BaseInput = ({ styles = {}, sx = {}, ...props }) => {
  return (
    <Input
      sx={{
        ...styles,
        ...sx,
      }}
      {...props}
    />
  );
};

export default BaseInput;
