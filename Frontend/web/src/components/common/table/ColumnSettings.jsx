import { ResetButton } from "../buttons/UtilityButtons";
import { useState } from "react";
import { Button, Checkbox, Flex, IconButton, Stack, Text } from "@chakra-ui/react";
import { FiArrowDown, FiArrowUp, FiColumns } from "react-icons/fi";
import AppModal from "../modal/AppModal";

export default function ColumnSettings({ columns, settings, save, failed }) {
  const [open, show] = useState(false);
  const { hidden = [], widths = {} } = settings;
  const keys = columns.map(column => column.accessor);
  function move(index, by) {
    const order = [...keys];
    order.splice(index + by, 0, ...order.splice(index, 1));
    save({ ...settings, order });
  }
  return <>
    <Button size="sm" variant="ghost" leftIcon={<FiColumns />} onClick={() => show(true)}>Columns</Button>
    {open && <AppModal isOpen title="Customise columns" onClose={() => show(false)}
      footer={<Flex gap={3} wrap="wrap" justify="end">
        <ResetButton onClick={() => save({})}>Reset columns</ResetButton>
        <Button colorScheme="teal" onClick={() => show(false)}>Done</Button>
      </Flex>}>
      <Stack spacing={4}>
        <Text fontSize="sm">Select visible columns. Use the arrows to reorder and the sliders to adjust width.</Text>
        {failed && <Text role="alert">Browser storage unavailable.</Text>}
        {columns.map(({ accessor: key, Header }, index) => {
          const title = typeof Header === "string" ? Header : key;
          const checked = !hidden.includes(key);
          return <Stack key={key} spacing={1}>
            <Flex gap={2} align="center">
              <Checkbox flex={1} isChecked={checked} isDisabled={checked && keys.length - hidden.length === 1}
                onChange={() => save({ ...settings, hidden: checked ? [...hidden, key] : hidden.filter(k => k !== key) })}>{title}</Checkbox>
              <IconButton size="sm" icon={<FiArrowUp />} aria-label={"Move up " + title} isDisabled={!index} onClick={() => move(index, -1)} />
              <IconButton size="sm" icon={<FiArrowDown />} aria-label={"Move down " + title} isDisabled={index === keys.length - 1} onClick={() => move(index, 1)} />
            </Flex>
            {checked && <Flex gap={3} align="center">
              <input style={{ flex: 1 }} type="range" aria-label={title + " width"} min={80} max={500} step={10}
                value={widths[key] || 160} onChange={e => save({ ...settings, widths: { ...widths, [key]: Number(e.target.value) } })} />
              <Text fontSize="xs">{widths[key] ? widths[key] + " px" : "Auto"}</Text>
            </Flex>}
          </Stack>;
        })}
      </Stack>
    </AppModal>}
  </>;
}
