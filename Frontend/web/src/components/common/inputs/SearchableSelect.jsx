import { useId, useRef, useState } from "react";
import { Box, Icon, Portal, Text, usePopper } from "@chakra-ui/react";
import { FaChevronDown } from "react-icons/fa";
import { colors } from "../../../styles/common/colors";
import { laptopDropdown } from "../../../styles/components/inputs/selectInput";
import { layoutScale } from "../../../styles/components/layout/layout";
import TextInput from "./TextInput";

export default function SearchableSelect({ label, options, value, onChange, placeholder, disabled,
  field: Field = TextInput, fieldProps = {}, onFocus, onBlur }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const [limit, setLimit] = useState(50);
  const list = useRef(null);
  const { referenceRef, popperRef } = usePopper({
    enabled: open, matchWidth: true, placement: "bottom-start", strategy: "fixed", gutter: 4,
  });
  const selected = options.find(option => option.value === value);
  const term = query.trim().toLowerCase();
  const matches = open && term
    ? options.filter(option => String(option.label).toLowerCase().includes(term))
    : options;

  function resetResults() {
    setActive(-1);
    setLimit(50);
    if (list.current) list.current.scrollTop = 0;
  }

  function close() {
    setOpen(false);
    setQuery("");
    resetResults();
  }

  function choose(option) {
    if (!option || option.disabled) return;
    close();
    onChange(option.value);
  }

  function handleKey(event) {
    if (event.nativeEvent.isComposing) return;
    fieldProps.onKeyDown?.(event);
    if (event.defaultPrevented) return;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (!open) setOpen(true);
      else if (active >= 0 || term) choose(matches[active] ?? matches.find(item => !item.disabled));
      else close();
    } else if (["ArrowDown", "ArrowUp"].includes(event.key) && matches.length) {
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      let next = active < 0 && step < 0 ? 0 : active;
      for (let i = 0; i < matches.length; i++) {
        next = (next + step + matches.length) % matches.length;
        if (!matches[next].disabled) break;
      }
      if (matches[next].disabled) return;
      setLimit(Math.max(limit, next + 1));
      setActive(next);
      requestAnimationFrame(() => document.getElementById(id + "-" + next)?.scrollIntoView({ block: "nearest" }));
    }
  }

  return (
    <Box ref={referenceRef} position="relative" minW={0}>
      <Field {...fieldProps} role="combobox" label={Field === TextInput ? label : undefined} autoComplete="off" isDisabled={disabled}
        aria-expanded={open} aria-controls={open ? id : undefined} aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? id + "-" + active : undefined}
        value={open ? query : selected?.label ?? (value ? "#" + value : "")}
        placeholder={open ? "Type to search..." : placeholder}
        sx={{ ...laptopDropdown, ...fieldProps.sx, pr: 10, textOverflow: "ellipsis" }}
        onFocus={event => { onFocus?.(event); setOpen(true); }} onClick={() => setOpen(true)}
        onBlur={event => { close(); onBlur?.(event); }}
        onKeyDown={handleKey} onChange={event => {
          setOpen(true);
          setQuery(event.target.value);
          resetResults();
        }} />
      <Icon as={FaChevronDown} position="absolute" right={4} top="50%" transform="translateY(-50%)"
        color={colors.textAccent} pointerEvents="none" aria-hidden />
      {open && <Portal><Box ref={popperRef} zIndex="popover" maxW="calc(100vw - 16px)">
        <Box ref={list} id={id} role="listbox" aria-label={label} overscrollBehavior="contain"
        sx={{ ...layoutScale, fontSize: "max(12px, calc(0.875rem * var(--layout-scale, 1)))" }}
        onScroll={event => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
          if (limit < matches.length && scrollHeight - scrollTop - clientHeight < 80) setLimit(limit + 50);
        }}
        w="full" zIndex="dropdown" bg={colors.surface} borderWidth="1px" borderColor={colors.borderLight}
        boxShadow="lg" borderRadius="lg" p={1} maxH="min(280px, 40vh)" overflowY="auto"
        onMouseDown={event => event.preventDefault()}>
        {matches.slice(0, limit).map((option, index) => (
          <Box key={option.value + "-" + index} id={id + "-" + index} role="option" aria-selected={option.value === value}
            aria-disabled={option.disabled} opacity={option.disabled ? 0.55 : 1}
            cursor={option.disabled ? "not-allowed" : "pointer"} px={3} py={2} borderRadius="md" overflowWrap="anywhere"
            fontWeight={option.value === value ? "bold" : "normal"}
            bg={active === index ? colors.primaryBg : undefined} color={colors.textPrimary}
            _hover={{ bg: colors.primaryBg }} onClick={() => choose(option)}>
            {option.label}
          </Box>
        ))}
        {!matches.length && <Text role="status" p={3}>No matches found</Text>}
      </Box></Box></Portal>}
    </Box>
  );
}
