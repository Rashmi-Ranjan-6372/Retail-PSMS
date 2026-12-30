import { Box, FormControl, FormErrorMessage, FormHelperText, FormLabel } from "@chakra-ui/react";
import {
  floatingLabel,
  floatingLabelActive,
  helperText as helperTextStyle,
} from "../../../styles/components/inputs";

const FloatingField = ({
  id,
  label,
  isRequired = false,
  isActive = false,
  labelOffset,
  labelTop,
  helperText,
  errorMessage,
  isInvalid,
  children,
}) => {

  return (
    <FormControl isInvalid={Boolean(isInvalid || errorMessage)} id={id} minW={0} width="100%" isRequired={isRequired}>
      <Box position="relative" sx={{
        "&:has(input:autofill) > label": floatingLabelActive,
        "&:has(input:-webkit-autofill) > label": floatingLabelActive,
      }}>
        {label && (
          <FormLabel
            sx={{
              ...floatingLabel,
              ...(labelOffset && { left: labelOffset }),
              ...(labelTop && { top: labelTop }),
              ...(isActive && floatingLabelActive),
              m: 0,
              zIndex: 2,
            }}
          >
            {label}
          </FormLabel>
        )}
        {children}
      </Box>
      {errorMessage && <FormErrorMessage>{errorMessage}</FormErrorMessage>}
      {helperText && !errorMessage && <FormHelperText sx={helperTextStyle}>{helperText}</FormHelperText>}
    </FormControl>
  );
};

export default FloatingField;
