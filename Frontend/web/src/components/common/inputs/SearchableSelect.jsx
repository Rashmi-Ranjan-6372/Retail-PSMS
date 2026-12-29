import { useId, useState } from "react";
import { Box, Icon, Text } from "@chakra-ui/react";
import { FaChevronDown } from "react-icons/fa";
import { colors } from "../../../styles/common/colors";
import TextInput from "./TextInput";

export default function SearchableSelect({ label, options, value, onChange, placeholder, disabled }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const selected = options.find(option => option.value === value);
  const term = query.trim().toLowerCase();
  const matches = term ? options.filter(option => option.label.toLowerCase().includes(term)) : options;

  function close() {
    setOpen(false);
    setQuery("");
    setActive(-1);
  }

  function choose(option) {
    close();
    onChange(option.value);
  }

  function handleKey(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (!open) setOpen(true);
      else if (matches.length) choose(matches[active] ?? matches[0]);
    } else if (["ArrowDown", "ArrowUp"].includes(event.key) && matches.length) {
      event.preventDefault();
      setOpen(true);
      const next = event.key === "ArrowDown" ? (active + 1) % matches.length
        : active <= 0 ? matches.length - 1 : active - 1;
      setActive(next);
      requestAnimationFrame(() => document.getElementById(id + "-" + next)?.scrollIntoView({ block: "nearest" }));
    }
  }

  return (
    <Box position="relative">
      <TextInput role="combobox" label={label} autoComplete="off" isDisabled={disabled}
        aria-expanded={open} aria-controls={open ? id : undefined} aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? id + "-" + active : undefined}
        value={open ? query : selected?.label ?? (value ? "#" + value : "")}
        placeholder={placeholder} sx={{ pr: 10, textOverflow: "ellipsis" }}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={close}
        onKeyDown={handleKey} onChange={event => {
          setOpen(true);
          setQuery(event.target.value);
          setActive(-1);
        }} />
      <Icon as={FaChevronDown} position="absolute" right={4} top="50%" transform="translateY(-50%)"
        color={colors.textAccent} pointerEvents="none" aria-hidden />
      {open && <Box id={id} role="listbox" aria-label={label} position="absolute" top="100%" mt={1}
        w="full" zIndex="dropdown" bg={colors.surface} borderWidth="1px" borderColor={colors.borderLight}
        boxShadow="lg" borderRadius="lg" p={1} maxH="min(280px, 40vh)" overflowY="auto"
        onMouseDown={event => event.preventDefault()}>
        {matches.map((option, index) => (
          <Box key={option.value} id={id + "-" + index} role="option" aria-selected={option.value === value}
            cursor="pointer" px={3} py={2} borderRadius="md" fontSize="sm" overflowWrap="anywhere"
            fontWeight={option.value === value ? "bold" : "normal"}
            bg={active === index ? colors.primaryBg : undefined} color={colors.textPrimary}
            _hover={{ bg: colors.primaryBg }} onClick={() => choose(option)}>
            {option.label}
          </Box>
        ))}
        {!matches.length && <Text role="status" fontSize="sm" p={3}>No matches found</Text>}
      </Box>}
    </Box>
  );
}
