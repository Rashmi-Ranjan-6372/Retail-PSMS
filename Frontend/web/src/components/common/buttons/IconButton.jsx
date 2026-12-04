import { IconButton as ChakraIconButton } from "@chakra-ui/react";
import { iconButton } from "../../../styles/components/buttons";

const IconButton = ({
  icon,
  "aria-label": ariaLabel = "icon-button",
  sx,
  ...props
}) => {
  return (
    <ChakraIconButton
      sx={{
        ...iconButton,
        ...sx,
      }}
      icon={icon}
      aria-label={ariaLabel}
      {...props}
    />
  );
};

export default IconButton;
