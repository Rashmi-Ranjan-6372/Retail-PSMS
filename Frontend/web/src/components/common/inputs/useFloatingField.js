import { useState } from "react";

const useFloatingField = ({
  value,
  defaultValue = "",
  onChange,
  onFocus,
  onBlur,
  alwaysFloat = false,
}) => {
  const [focused, setFocused] = useState(false);
  const [internalValue, setInternalValue] = useState(defaultValue);
  const currentValue = value !== undefined ? value : internalValue;

  return {
    isActive:
      alwaysFloat || focused || String(currentValue ?? "").length > 0,
    fieldProps: {
      ...(value !== undefined ? { value } : { defaultValue }),
      onChange: (event) => {
        if (value === undefined) setInternalValue(event.target.value);
        onChange?.(event);
      },
      onFocus: (event) => {
        setFocused(true);
        onFocus?.(event);
      },
      onBlur: (event) => {
        setFocused(false);
        onBlur?.(event);
      },
    },
  };
};

export default useFloatingField;
