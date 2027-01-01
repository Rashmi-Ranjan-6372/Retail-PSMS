import { useState } from "react";

const useFloatingField = ({
  value,
  defaultValue = "",
  onChange,
  onFocus,
  onBlur,
  alwaysFloat = false,
}) => {
  const [validation, setValidation] = useState(null);
  const [focused, setFocused] = useState(false);
  const [internalValue, setInternalValue] = useState(defaultValue);
  const currentValue = value !== undefined ? value : internalValue;

  return {
    currentValue,
    validationMessage: validation?.value === String(currentValue ?? "") ? validation.message : "",
    isActive:
      alwaysFloat || focused || String(currentValue ?? "").length > 0,
    fieldProps: {
      ...(value !== undefined ? { value } : { defaultValue }),
      onChange: (event) => {
        if (value === undefined) setInternalValue(event.target.value);
        if (validation) setValidation({ value: event.target.value, message: event.target.validationMessage });
        onChange?.(event);
      },
      onFocus: (event) => {
        setFocused(true);
        onFocus?.(event);
      },
      onBlur: (event) => {
        setFocused(false);
        setValidation({ value: event.target.value, message: event.target.validationMessage });
        onBlur?.(event);
      },
    },
  };
};

export default useFloatingField;
