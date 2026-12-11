import { useId } from "react";
import { Textarea } from "@chakra-ui/react";

import { textArea } from "../../../styles/components/inputs";
import FloatingField from "./FloatingField";
import useFloatingField from "./useFloatingField";

const TextArea = ({
  sx = {},
  label,
  id,
  isRequired = false,
  value,
  defaultValue = "",
  onChange,
  onFocus,
  onBlur,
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
  });

  return (
    <FloatingField
      id={inputId}
      label={label}
      isRequired={isRequired}
      isActive={isActive}
      labelTop="24px"
    >
      <Textarea
        id={inputId}
        isRequired={isRequired}
        sx={{
          ...textArea,
          ...sx,
          ...(label && !isActive && {
            _placeholder: { ...textArea._placeholder, ...sx._placeholder, opacity: 0 },
          }),
        }}
        {...fieldProps}
        {...props}
      />
    </FloatingField>
  );
};

export default TextArea;
