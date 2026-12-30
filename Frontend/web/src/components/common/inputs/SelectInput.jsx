import { useId } from "react";
import { Select } from "@chakra-ui/react";

import { compactInput, selectInput } from "../../../styles/components/inputs";
import FloatingField from "./FloatingField";
import useFloatingField from "./useFloatingField";

const SelectInput = ({
  children,
  sx = {},
  label,
  errorMessage,
  isInvalid,
  id,
  isRequired = false,
  value,
  defaultValue = "",
  onChange,
  onFocus,
  onBlur,
  size,
  ...props
}) => {
  const generatedId = useId();
  const inputId = id || generatedId;
  const { isActive, fieldProps, validationMessage } = useFloatingField({
    value,
    defaultValue,
    onChange,
    onFocus,
    onBlur,
    alwaysFloat: true,
  });

  return (
    <FloatingField
      id={inputId}
      label={label}
      errorMessage={errorMessage || validationMessage}
      isInvalid={isInvalid}
      isRequired={isRequired}
      isActive={isActive}
    >
      <Select
        id={inputId}
        isRequired={isRequired}
        size={size}
        sx={{ ...selectInput, ...(size === "sm" && compactInput), ...sx }}
        {...fieldProps}
        {...props}
      >
        {children}
      </Select>
    </FloatingField>
  );
};

export default SelectInput;
