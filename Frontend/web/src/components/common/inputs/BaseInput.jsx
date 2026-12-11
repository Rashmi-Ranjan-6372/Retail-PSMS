import { useId } from "react";
import { Input } from "@chakra-ui/react";
import { compactInput } from "../../../styles/components/inputs";
import FloatingField from "./FloatingField";
import useFloatingField from "./useFloatingField";

const BaseInput = ({
  styles = {},
  sx = {},
  label,
  labelOffset,
  helperText,
  id,
  value,
  defaultValue = "",
  onChange,
  onFocus,
  onBlur,
  isRequired = false,
  type = "text",
  size,
  ...props
}) => {
  const generatedId = useId();
  const inputId = id || generatedId;
  const { isActive, fieldProps } = useFloatingField({
    value,
    defaultValue,
    onChange,
    onFocus,
    onBlur,
    alwaysFloat: ["date", "datetime-local", "month", "time", "week"].includes(type),
  });

  const inputElement = (
    <Input
      id={inputId}
      type={type}
      size={size}
      isRequired={isRequired}
      {...fieldProps}
      sx={{
        ...styles,
        ...(size === "sm" && compactInput),
        ...sx,
        ...(label && !isActive && {
          _placeholder: { ...styles._placeholder, ...sx._placeholder, opacity: 0 },
        }),
      }}
      {...props}
    />
  );

  return (
    <FloatingField
      id={inputId}
      label={label}
      isRequired={isRequired}
      isActive={isActive}
      labelOffset={labelOffset}
      helperText={helperText}
    >
      {inputElement}
    </FloatingField>
  );
};

export default BaseInput;
