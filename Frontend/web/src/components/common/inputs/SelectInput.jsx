import { Children, useId, useMemo, useRef } from "react";
import { Input, Select } from "@chakra-ui/react";

import { compactInput, selectInput } from "../../../styles/components/inputs";
import FloatingField from "./FloatingField";
import useFloatingField from "./useFloatingField";
import SearchableSelect from "./SearchableSelect";

export const SEARCH_THRESHOLD = 10;

function readOption(child) {
  const label = child.props.label ?? Children.toArray(child.props.children).join("");
  return { label: String(label).trim(), value: String(child.props.value ?? label), disabled: child.props.disabled };
}

const SelectInput = ({
  children,
  searchable,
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
  const native = useRef(null);
  const generatedId = useId();
  const inputId = id || generatedId;
  const { currentValue, isActive, fieldProps, validationMessage } = useFloatingField({
    value,
    defaultValue,
    onChange,
    onFocus,
    onBlur,
    alwaysFloat: true,
  });

  const styles = { ...selectInput, ...(size === "sm" && compactInput), ...sx };
  const options = useMemo(() => {
    if (props.multiple || searchable === false) return null;
    const items = [];
    Children.forEach(children, child => { if (child != null) items.push(child); });
    if (items.some(item => item.type !== "option")) return null;
    const visible = items.filter(item => !item.props.hidden);
    if (!searchable && visible.filter(item => item.props.value !== "").length < SEARCH_THRESHOLD) return null;
    const choices = visible.map(readOption);
    if (props.placeholder) choices.unshift({ value: "", label: props.placeholder });
    return choices;
  }, [children, props.multiple, props.placeholder, searchable]);
  const selected = options?.find(item => item.value === String(currentValue ?? "")) ??
    options?.find(item => !item.disabled);

  return (
    <FloatingField
      id={inputId}
      label={label}
      errorMessage={errorMessage || validationMessage}
      isInvalid={isInvalid}
      isRequired={isRequired}
      isActive={isActive}
    >
      {options ? <>
        {/* Keep native form submission, required validation and existing change handlers. */}
        <select hidden ref={native} name={props.name} required={isRequired || props.required}
          disabled={props.isDisabled || props.disabled} form={props.form}
          value={fieldProps.value} defaultValue={fieldProps.defaultValue} onChange={fieldProps.onChange}
          onInvalid={event => {
            event.preventDefault();
            fieldProps.onBlur(event);
            document.getElementById(inputId)?.focus();
          }}>
          {props.placeholder && <option value="">{props.placeholder}</option>}
          {children}
        </select>
        <SearchableSelect field={Input} label={label || props["aria-label"]} options={options}
          value={selected?.value ?? ""} disabled={props.isDisabled || props.disabled}
          fieldProps={{ ...props, name: undefined, required: false, isRequired: false,
            "aria-required": isRequired || props.required, id: inputId, size, sx: styles }}
          onFocus={fieldProps.onFocus}
          onBlur={() => fieldProps.onBlur({ target: native.current, currentTarget: native.current })}
          onChange={next => {
            native.current.value = next;
            native.current.dispatchEvent(new Event("change", { bubbles: true }));
          }} />
      </> : <Select
        id={inputId}
        isRequired={isRequired}
        size={size}
        sx={styles}
        {...fieldProps}
        {...props}
      >
        {children}
      </Select>}
    </FloatingField>
  );
};

export default SelectInput;
