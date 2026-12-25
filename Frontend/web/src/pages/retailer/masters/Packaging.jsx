import { Box, Checkbox, Flex, Grid, Stack, Text } from "@chakra-ui/react";
import { OutlineButton } from "../../../components/common/buttons";
import { TextInput } from "../../../components/common/inputs";
import { fieldGrid } from "../../../styles/components/forms";

const emptyPack = {
  variant_name: "", units_per_pack: 1, sku: "", barcode: "",
  loose_sale_allowed: true, is_active: true,
};

export function PackagingEditor({ packs, onChange }) {
  function update(index, key, value) {
    onChange(packs.map((pack, i) => i === index ? { ...pack, [key]: value } : pack));
  }

  return (
    <Stack spacing={3}>
      <Text fontWeight="semibold">Packaging details (optional)</Text>
      {packs.map((pack, index) => (
        <Stack key={pack.id ?? "new-" + index} borderWidth="1px" rounded="md" p={3}>
          <Flex align="center" justify="space-between">
            <Text fontSize="sm" fontWeight="semibold">Package {index + 1}</Text>
            {pack.id ? (
              <Checkbox colorScheme="teal" isChecked={pack.is_active}
                onChange={e => update(index, "is_active", e.target.checked)}>
                Active
              </Checkbox>
            ) : (
              <OutlineButton type="button" size="sm"
                onClick={() => onChange(packs.filter((_, i) => i !== index))}>
                Remove
              </OutlineButton>
            )}
          </Flex>
          <Grid {...fieldGrid}>
            {Object.entries({
              variant_name: "Packaging name", units_per_pack: "Units per pack",
              sku: "SKU", barcode: "Barcode",
            }).map(([key, label]) => (
              <TextInput key={key} name={`packs-${index}-${key}`} label={label}
                value={pack[key] ?? ""}
                isRequired={key === "variant_name" || key === "units_per_pack"}
                placeholder={key === "variant_name" ? "e.g. Strip of 10" : undefined}
                {...(key === "units_per_pack" ? { type: "number", min: 1, step: 1 } : { maxLength: 100 })}
                onChange={e => update(index, key, e.target.value)} />
            ))}
          </Grid>
          <Checkbox colorScheme="teal" isChecked={pack.loose_sale_allowed}
            onChange={e => update(index, "loose_sale_allowed", e.target.checked)}>
            Allow loose sales
          </Checkbox>
        </Stack>
      ))}
      <OutlineButton type="button" alignSelf="start" size="sm"
        onClick={() => onChange([...packs, { ...emptyPack }])}>
        {packs.length ? "+ Add another package" : "+ Add packaging"}
      </OutlineButton>
    </Stack>
  );
}

export function PackagingDetails({ row }) {
  if (!row.variants?.length) return null;
  return (
    <Stack mt={4}>
      <Text fontWeight="semibold">Packaging details</Text>
      {row.variants.map(pack => (
        <Box key={pack.id} borderWidth="1px" rounded="md" p={3} fontSize="sm" overflowWrap="anywhere">
          <Text fontWeight="semibold">{pack.variant_name}{!pack.is_active && " (inactive)"}</Text>
          <Text>{pack.units_per_pack} units per pack | Loose sales {pack.loose_sale_allowed ? "allowed" : "disabled"}</Text>
          {pack.sku && <Text>SKU: {pack.sku}</Text>}
          {pack.barcode && <Text>Barcode: {pack.barcode}</Text>}
        </Box>
      ))}
    </Stack>
  );
}
