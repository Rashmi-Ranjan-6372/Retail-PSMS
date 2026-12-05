import { useState, useId } from "react";
import { Input, FormControl, FormLabel } from "@chakra-ui/react";

import {
  floatingLabel,
  floatingLabelActive,
} from "../../../styles/components/inputs";

const BaseInput = ({
  styles = {},
  sx = {},
  label,
  id,
  value,
  defaultValue = "",
  onChange,
  onFocus,
  onBlur,
  isRequired = false,
  ...props
}) => {
  const generatedId = useId();
  const inputId = id || generatedId;

  const [focused, setFocused] = useState(false);
  const [internalValue, setInternalValue] = useState(defaultValue);

  const currentValue = value !== undefined ? value : internalValue;
  const isActive = focused || String(currentValue ?? "").length > 0;

  const handleChange = (e) => {
    setInternalValue(e.target.value);
    onChange?.(e);
  };

  const inputElement = (
    <Input
      id={inputId}
      value={value}
      defaultValue={value === undefined ? defaultValue : undefined}
      onChange={handleChange}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      sx={{
        ...styles,
        ...sx,
      }}
      {...props}
    />
  );

  if (!label) {
    return inputElement;
  }

  return (
    <FormControl position="relative" width="100%" isRequired={isRequired}>
      <FormLabel
        htmlFor={inputId}
        sx={{
          ...floatingLabel,
          ...(isActive ? floatingLabelActive : {}),
          m: 0,
          zIndex: 2,
        }}
      >
        {label}
      </FormLabel>

      {inputElement}
    </FormControl>
  );
};

export default BaseInput;
