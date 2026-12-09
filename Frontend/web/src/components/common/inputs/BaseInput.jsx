import { useId } from "react";
import { Input } from "@chakra-ui/react";
import FloatingField from "./FloatingField";
import useFloatingField from "./useFloatingField";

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
  type = "text",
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
    alwaysFloat: type === "date",
  });

  const inputElement = (
    <Input
      id={inputId}
      type={type}
      isRequired={isRequired}
      {...fieldProps}
      sx={{
        ...styles,
        ...sx,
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
    >
      {inputElement}
    </FloatingField>
  );
};

export default BaseInput;
