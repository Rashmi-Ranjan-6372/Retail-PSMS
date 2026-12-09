import { FormControl, FormLabel } from "@chakra-ui/react";
import {
  floatingLabel,
  floatingLabelActive,
} from "../../../styles/components/inputs";

const FloatingField = ({
  id,
  label,
  isRequired = false,
  isActive = false,
  children,
}) => {
  if (!label) return children;

  return (
    <FormControl position="relative" width="100%" isRequired={isRequired}>
      <FormLabel
        htmlFor={id}
        sx={{
          ...floatingLabel,
          ...(isActive ? floatingLabelActive : {}),
          m: 0,
          zIndex: 2,
        }}
      >
        {label}
      </FormLabel>
      {children}
    </FormControl>
  );
};

export default FloatingField;
