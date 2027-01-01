import ScanButton from "./ScanButton";
import { useState } from "react";
import { Alert, Box, Flex, Stack, Text } from "@chakra-ui/react";
import { SelectInput, TextInput } from "../../../components/common";
import { conditions, holds } from "./storage";

export function StorageFields({ fields, change, bulk }) {
  const number = key => ({ type: "number", isRequired: !!bulk, min: key === "capacity" || key === "racks" ? 1 : 0,
    max: bulk ? 50 : 2147483647, value: fields[key] ?? "",
    onChange: e => change({ [key]: e.target.value === "" ? null : Number(e.target.value) }) });
  const select = key => ({ value: fields[key] ?? "", onChange: e => change({ [key]: e.target.value }) });
  return <>
    <SelectInput label="Storage condition" {...select("storage")}>
      {Object.entries(conditions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </SelectInput>
    {bulk ? <>
      <TextInput label="Racks" {...number("racks")} />
      <TextInput label="Shelves per rack" {...number("shelves")} />
      <TextInput label="Bins per shelf" {...number("bins")} />
      <Text>{fields.racks * (1 + fields.shelves * (1 + fields.bins))} locations · Maximum 250 per operation</Text>
    </> : <>
      <SelectInput label="Location use" {...select("quarantine")}>
        <option value="">Regular stock</option>
        {Object.entries(holds).map(([key,label]) => <option key={key} value={key}>Quarantine · {label}</option>)}
      </SelectInput>
      <SelectInput label="Quantity unit" {...select("capacity_unit")}>
        <option value="packs">Packs</option><option value="pieces">Pieces</option>
      </SelectInput>
      <TextInput label="Capacity (blank for unlimited)" {...number("capacity")} />
      <TextInput label="Refill at or below (optional)" {...number("refill_at")} />
      <Text fontSize="sm">Limits apply to stock stored directly here. Leave the refill level blank for quarantine.</Text>
    </>}
  </>;
}

export function CheckFields({ data, fields, change }) {
  const [location, setLocation] = useState("");
  const scope = new Set([Number(location)]);
  for (const kind of ["shelf", "bin"]) {
    for (const loc of data.locations) if (loc.kind === kind && scope.has(loc.parent)) scope.add(loc.id);
  }
  const batches = data.batches.map(batch => ({ ...batch, expected: batch.placements.reduce(
    (total, placement) => total + (scope.has(placement.location) ? placement.quantity : 0), 0) }))
    .sort((a,b) => b.expected - a.expected);
  const difference = Number(fields.counted) - fields.expected;
  return <Stack spacing={4}>
    <ScanButton branch={data.branch} locations={data.locations} onSelect={row => {
      setLocation(String(row.id));
      change({ location: row.id, batch: "", counted: "" });
    }} />
    <SelectInput label="Location" isRequired value={location} onChange={e => {
      setLocation(e.target.value);
      change({ location: Number(e.target.value), batch: "", counted: "" });
    }}>
      <option value="">Choose location</option>
      {data.locations.filter(l => l.is_active).map(l => <option key={l.id} value={l.id}>{l.full_code} · {l.name}</option>)}
    </SelectInput>
    <SelectInput label="Product and batch" value={fields.batch || ""} isRequired onChange={e => {
      const batch = batches.find(b => b.id === +e.target.value);
      change({ batch: batch?.id, expected: batch?.expected, counted: "" });
    }}>
      <option value="">Choose batch</option>
      {location && batches.map(b => <option key={b.id} value={b.id}>{b.product_name} · {b.batch_no} · {b.expected} {b.unit}</option>)}
    </SelectInput>
    <TextInput label="Physical count" type="number" min={0} isRequired value={fields.counted ?? ""}
      onChange={e => change({ counted: e.target.value })} />
    {fields.batch && fields.counted !== "" && <Alert status={difference ? "warning" : "success"}>
      System {fields.expected} · Difference {difference > 0 ? "+" : ""}{difference}
    </Alert>}
    <Text fontSize="sm">Include all child locations. This records a count only. Investigate differences before making stock adjustments.</Text>
  </Stack>;
}

export function ReceiptLocation({ plan, line, update, required, branch }) {
  if (!plan) return null;
  const { options, selected, best, unit, quantity } = plan;
  return <Box>
    <Flex gap={3} wrap="wrap">
      <Box flex="1 1 12rem"><SelectInput label="Storage" value={line.storage || "room"}
        onChange={e => update({ storage: e.target.value, location: undefined })}>
        {Object.entries(conditions).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
      </SelectInput></Box>
      <Box flex="2 1 16rem"><SelectInput label="Receive into" isRequired={Boolean(required || (line.location && !selected))}
        value={selected?.id || ""} onChange={e => update({ location: Number(e.target.value) || null })}>
        <option value="">{required ? "Choose location" : "Leave unassigned"}</option>
        {options.map(loc => <option value={loc.id} key={loc.id}>{loc.full_code} {loc.name} {loc.id === best?.id ? "· Suggested" : ""}
          {Number.isFinite(loc.free) ? " · " + loc.free + " free" : ""}</option>)}
      </SelectInput></Box>
    </Flex>
    <Flex gap={2} align="center" wrap="wrap" mt={2}>
      <ScanButton label="Scan destination" branch={branch} locations={options} onSelect={loc => {
        if (loc.receiving_blocked || loc.quarantine || !options.some(option => option.id === loc.id)) {
          return "Location unavailable. Check capacity, storage and maintenance.";
        }
        update({ location: loc.id });
      }} />
    <Text mt={1} fontSize="sm">{quantity} {unit} · {selected ? "Receive into " + selected.full_code :
      line.location ? "Location no longer fits. Choose again." : options.length ? "No location selected" : "No matching location fits this line"}</Text>
    </Flex>
  </Box>;
}
