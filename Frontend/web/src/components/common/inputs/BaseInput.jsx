import { useId } from "react";
import { Input } from "@chakra-ui/react";
import { compactInput } from "../../../styles/components/inputs";
import FloatingField from "./FloatingField";
import useFloatingField from "./useFloatingField";

const BaseInput = ({
  styles = {},
  sx = {},
  label,
  errorMessage,
  isInvalid,
  labelOffset,
  helperText,
  endAction,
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
  const { isActive, fieldProps, validationMessage } = useFloatingField({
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
      errorMessage={errorMessage || validationMessage}
      isInvalid={isInvalid}
      isRequired={isRequired}
      isActive={isActive}
      labelOffset={labelOffset}
      helperText={helperText}
    >
      {inputElement}
      {endAction}
    </FloatingField>
  );
};

export default BaseInput;
