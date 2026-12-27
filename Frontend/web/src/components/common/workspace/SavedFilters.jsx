import { useState } from "react";
import { Button, Flex, Input, Stack, Text } from "@chakra-ui/react";
import { FiBookmark } from "react-icons/fi";
import AppModal from "../modal/AppModal";
import { usePreference } from "./preferences";

export default function SavedFilters({ filters, apply, scope }) {
  const [saved, save, failed] = usePreference("filters:" + location.pathname + ":" + scope, []);
  const [open, show] = useState(false);
  const [name, setName] = useState("");
  const label = name.trim();
  const others = saved.filter(item => item.label !== label);
  return <>
    <Button size="sm" variant="ghost" leftIcon={<FiBookmark />} onClick={() => show(true)}>Saved filters</Button>
    {open && <AppModal isOpen title="Saved filters" onClose={() => show(false)}>
      <Stack spacing={3}>
        <Text fontSize="sm">Save the current filters, including search text, in this browser.</Text>
        <Flex gap={2} as="form" onSubmit={e => {
          e.preventDefault();
          if (!label) return;
          save([{ label, filters }, ...others]);
          setName("");
        }}>
          <Input aria-label="Filter name" placeholder="Filter name" maxLength={60} value={name} onChange={e => setName(e.target.value)} />
          <Button type="submit" colorScheme="teal" isDisabled={!label}>{others.length === saved.length ? "Save" : "Replace"}</Button>
        </Flex>
        {failed && <Text role="alert">Browser storage unavailable.</Text>}
        {saved.map(item => <Flex key={item.label} gap={2} align="center">
          <Text flex={1} overflowWrap="anywhere">{item.label}</Text>
          <Button size="sm" onClick={() => { apply(item.filters); show(false); }}>Apply</Button>
          <Button size="sm" colorScheme="red" variant="ghost" onClick={() => save(saved.filter(entry => entry !== item))}>Remove</Button>
        </Flex>)}
      </Stack>
    </AppModal>}
  </>;
}
