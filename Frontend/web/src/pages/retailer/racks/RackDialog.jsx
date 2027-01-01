import ScanButton from "./ScanButton";
import { CheckFields, StorageFields } from "./RackTools";
import { useEffect, useState } from "react";
import { Alert, Box, Button, Checkbox, Flex, Stack, Text } from "@chakra-ui/react";
import { AppModal, SelectInput, TextInput } from "../../../components/common";
import SearchableSelect from "../../../components/common/inputs/SearchableSelect";
import { errorText } from "../../shared/records/errorText";
import { defaults, movementError, nextCode, placementOptions } from "./rackData";
import { products, saveRack } from "./rackApi";

const kinds = { rack: "Rack", shelf: "Shelf", bin: "Bin" };
const parentKind = { shelf: "rack", bin: "shelf" };
const flags = {
  enabled: "Enable rack management",
  require_location_on_receipt: "Require a location on purchase entry",
  show_location_at_pos: "Show location at POS and in sales history",
  suggest_preferred_location: "Suggest preferred locations",
  allow_split_allocations: "Allow a batch in multiple locations",
};
const locationLabel = item => [item.full_code, item.name, item.storage, item.quarantine && "Hold · " + item.quarantine].filter(Boolean).join(" · ");
const id = value => value ? Number(value) : null;

function movementFields(row, data, source) {
  const { suggestion, limit } = placementOptions(row, data, source);
  const quantity = row.remaining < 0 ? Math.min(-row.remaining, limit) : "";
  return { source, destination: suggestion?.id ?? null, quantity, remarks: "" };
}

function initialFields(action, row, data) {
  if (action === "settings") return Object.fromEntries(Object.keys(defaults).map(key => [key, data.settings[key]]));
  if (action === "preference") return { product: row?.product, location: row?.location };
  if (action === "bulk") return { racks: 1, shelves: 3, bins: 3, storage: "room" };
  if (action === "move" && row.dragSource) return {
    ...movementFields(row, data, row.dragSource), destination: row.dragTarget,
  };
  if (action === "move") return movementFields(row, data, row.remaining > 0 ? null : row.placements[0]?.location);
  if (action === "location") {
    if (row) return { name: row.name, storage: row.storage, quarantine: row.quarantine, capacity: row.capacity,
      capacity_unit: row.capacity_unit, refill_at: row.refill_at };
    const layout = data.settings.default_layout;
    const has = kind => data.locations.some(item => item.is_active && item.kind === kind);
    const kind = layout === "bin" && has("shelf") ? "bin" : layout !== "rack" && has("rack") ? "shelf" : "rack";
    return { storage: "room", quarantine: "", capacity_unit: "packs", kind, parent: null, name: "", code: nextCode(data.locations, kind, null) };
  }
  return {};
}

function PreferenceFields({ row, fields, change, data }) {
  const [options, setOptions] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (row) return;
    const controller = new AbortController();
    products(controller.signal).then(items => {
      const mapped = new Set(data.preferences.map(item => item.product));
      const available = items.filter(item => !mapped.has(item.id));
      setOptions(available.map(item => ({
        value: String(item.id), label: [item.name, item.strength, "#" + item.id].filter(Boolean).join(" · "),
      })));
      if (!available.length) setError("No active products without a preference.");
    }).catch(err => { if (!controller.signal.aborted) setError(errorText(err)); });
    return () => controller.abort();
  }, [data, row]);
  return <>
    {row ? <Text fontWeight="semibold">{row.product_name}</Text> :
      <SearchableSelect label="Product" placeholder="Search products" options={options}
        value={String(fields.product ?? "")} onChange={value => change({ product: id(value) })} />}
    {error && <Text role="alert">{error}</Text>}
    <SelectInput label="Preferred location" isRequired value={fields.location ?? ""}
      onChange={e => change({ location: id(e.target.value) })}>
      <option value="">Select location</option>
      {data.locations.filter(item => item.is_active && !item.receiving_blocked).map(item =>
        <option key={item.id} value={item.id}>{locationLabel(item)}</option>)}
    </SelectInput>
    <Text fontSize="sm">Changing this preference leaves current stock in place.</Text>
  </>;
}

export default function RackDialog({ dialog, data, close, saved }) {
  const { action, row } = dialog;
  const [fields, setFields] = useState(() => initialFields(action, row, data));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const change = patch => { setFields(current => ({ ...current, ...patch })); setError(""); };
  const titles = {
    maintenance: row?.maintenance ? "End maintenance" : "Start maintenance",
    bulk: "Bulk create locations", check: "Record physical count",
    settings: "Rack settings", location: row ? "Edit location" : "Add location",
    preference: row ? "Edit preference" : "Add preference", remove: "Remove preference",
    toggle: row?.is_active ? "Deactivate location" : "Activate location", move: row?.remaining < 0 ? "Release excess" : "Move stock",
  };
  const movement = action === "move" && placementOptions(row, data, fields.source);
  const from = data.locations.find(loc => loc.id === fields.source);
  const to = data.locations.find(loc => loc.id === fields.destination);
  const parent = data.locations.find(item => item.id === fields.parent);
  const parents = data.locations.filter(item => item.is_active && item.kind === parentKind[fields.kind]);
  const input = key => ({ value: fields[key] ?? "", onChange: e => change({ [key]: e.target.value }) });
  const changePath = (kind, parent) => change({ kind, parent, code: nextCode(data.locations, kind, parent) });

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const payload = { ...fields };
    if (action === "location" && fields.kind === "rack") delete payload.code;
    if (movement) {
      payload.quantity = Number(fields.quantity);
      const issue = movementError(row, data.settings, fields.source, fields.destination, payload.quantity, movement.limit);
      if (issue) return setError(issue);
    }
    if (action === "preference" && !fields.product) return setError("Select a product.");
    setSaving(true);
    try {
      await saveRack(action, data, row, payload);
      saved();
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  }

  return <AppModal isOpen title={titles[action]} onClose={() => !saving && close()}
    footer={<Flex gap={3}>
      <Button variant="ghost" isDisabled={saving} onClick={close}>Cancel</Button>
      <Button colorScheme={action === "remove" || (action === "toggle" && row.is_active) ? "red" : "teal"}
        type="submit" form="rack-form" isLoading={saving}>
        {["move", "toggle", "remove", "maintenance"].includes(action) ? titles[action] : "Save"}
      </Button>
    </Flex>}>
    <Stack as="form" id="rack-form" onSubmit={submit} spacing={5} py={3}>
      {action === "check" && <CheckFields {...{ fields, data, change }} />}
      {action === "bulk" && <StorageFields fields={fields} change={change} bulk />}
      {action === "settings" && <>
        <SelectInput label="Default storage layout" {...input("default_layout")}>
          <option value="rack">Rack only</option><option value="shelf">Rack and shelf</option>
          <option value="bin">Rack, shelf and bin</option>
        </SelectInput>
        {Object.entries(flags).map(([key, label]) =>
          <Checkbox key={key} colorScheme="teal" isChecked={fields[key]}
            onChange={e => change({ [key]: e.target.checked })}>{label}</Checkbox>)}
        <Text fontSize="sm">Disabling rack management pauses stock movements and keeps existing allocations.</Text>
      </>}
      {action === "location" && <>
        {row ? <Text fontWeight="bold">{row.full_code}</Text> : <>
          <SelectInput label="Location type" value={fields.kind} onChange={e => changePath(e.target.value, null)}>
            {Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </SelectInput>
          {fields.kind !== "rack" && <SelectInput label={"Parent " + parentKind[fields.kind]} isRequired
            value={fields.parent ?? ""} onChange={e => changePath(fields.kind, id(e.target.value))}>
            <option value="">{parents.length ? "Select parent" : "Create a " + parentKind[fields.kind] + " first"}</option>
            {parents.map(item => <option key={item.id} value={item.id}>{locationLabel(item)}</option>)}
          </SelectInput>}
          {fields.kind === "rack" ? (
            <TextInput label="Rack code" isReadOnly value={fields.code} helperText="Assigned automatically when saved." />
          ) : (
          <TextInput label="Code" isRequired maxLength={24} value={fields.code}
            onChange={e => change({ code: e.target.value.toUpperCase() })}
            helperText={"Location · " + [parent?.full_code, fields.code].filter(Boolean).join("-")} />
          )}
        </>}
        <TextInput label="Location name (optional)" maxLength={100} {...input("name")} />
        <StorageFields fields={fields} change={change} />
      </>}
      {action === "maintenance" && <Text>{row.maintenance
        ? "Allow incoming stock on " + row.full_code + " and all its shelves and bins again?"
        : "Block new stock, transfers in and returns to " + row.full_code + " and all its shelves and bins? Existing stock can still be sold or moved out."}</Text>}
      {action === "toggle" && <Text>{titles[action]} {row.full_code}?</Text>}
      {action === "remove" && <Text>Remove {row.location_code} as the preferred location for {row.product_name}? Existing stock will stay in place.</Text>}
      {action === "preference" && <PreferenceFields {...{ row, fields, change, data }} />}
      {movement && <>
        <Box><Text fontWeight="bold">{row.product_name}</Text><Text fontSize="sm">Batch {row.batch_no} · {row.quantity} {row.unit}</Text></Box>
        {row.remaining < 0 && <Alert status="warning">Recorded locations exceed physical stock by {-row.remaining} {row.unit}. Releasing units only corrects the location record.</Alert>}
        <Flex gap={2} wrap="wrap">
          <ScanButton label="Scan source" branch={data.branch} locations={data.locations} onSelect={loc => {
            if (!row.placements.some(p => p.location === loc.id)) return "This location does not contain the batch.";
            change(movementFields(row, data, loc.id));
          }} />
          <ScanButton label="Scan destination" branch={data.branch} locations={data.locations} onSelect={loc => {
            if (loc.receiving_blocked || !movement.destinations.some(item => item.id === loc.id)) {
              return "Choose another active destination outside maintenance.";
            }
            change({ destination: loc.id });
          }} />
        </Flex>
        <SelectInput label="From" value={fields.source ?? ""}
          onChange={e => change(movementFields(row, data, id(e.target.value)))}>
          {row.remaining > 0 && <option value="">Unassigned · {row.remaining}</option>}
          {row.placements.map(item => <option key={item.id} value={item.location}>{item.location_code} · {item.quantity}</option>)}
        </SelectInput>
        <SelectInput label="To" value={fields.destination ?? ""} isRequired={fields.source == null}
          onChange={e => change({ destination: id(e.target.value) })}>
          <option value="">{fields.source == null ? "Select location" : "Unassigned"}</option>
          {movement.destinations.map(item => <option key={item.id} value={item.id}>
            {locationLabel(item)}{movement.suggestion?.id === item.id ? " · Preferred" : ""}
          </option>)}
        </SelectInput>
        {to?.quarantine && <Alert status="warning">Stock placed on hold is excluded from sales.</Alert>}
        {from?.quarantine && !to?.quarantine && <Alert status="warning">Releasing this hold can make stock available for sale. Confirm release authorization first.</Alert>}
        <TextInput type="number" min={1} max={movement.limit} step={1} isRequired
          label={"Quantity · up to " + movement.limit + " " + row.unit} {...input("quantity")} />
        <TextInput label="Remarks (optional)" maxLength={255} {...input("remarks")} />
      </>}
      {error && <Alert status="error">{error}</Alert>}
    </Stack>
  </AppModal>;
}
