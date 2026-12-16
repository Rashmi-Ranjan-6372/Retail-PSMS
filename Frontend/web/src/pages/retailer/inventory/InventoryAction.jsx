import { useEffect, useState } from "react";
import { Alert, Box, Button, SimpleGrid, Stack, Text, useToast } from "@chakra-ui/react";
import { FaPlus } from "react-icons/fa";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import AccentButton from "../../../components/common/buttons/AccentButton";
import { AppModal } from "../../../components/common/modal";
import { SelectInput, TextInput } from "../../../components/common/inputs";
import { localDay } from "../../../utils/reporting";
import { errorText } from "../../shared/records/errorText";
import { list } from "../masters/masterApi";
import { allRecords } from "./inventoryApi";

async function lookups(section, signal) {
  if (section === "stock-batches") {
    const [branches, products] = await Promise.all(["branches", "products"].map(key => list(key, true, signal)));
    return { branches, products };
  }
  const [batches, branches] = await Promise.all([
    allRecords(ENDPOINTS.STOCK_BATCHES, signal),
    section === "stock-transfers" ? allRecords(ENDPOINTS.TRANSFER_DESTINATIONS, signal) : [],
  ]);
  return { batches, branches };
}

function InventoryForm({ report, close, onSaved }) {
  const section = report.filename;
  const creating = section === "stock-batches";
  const adjusting = section === "stock-adjustments";
  const moving = section === "stock-transfers";
  const loss = section === "expiry-damages";
  const [options, setOptions] = useState(null);
  const [form, setForm] = useState({ adjustment_type: "IN", issue_type: "DAMAGE" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();
  const [today] = useState(() => localDay(Date.now()));

  useEffect(() => {
    const controller = new AbortController();
    lookups(section, controller.signal).then(data => {
      if (!controller.signal.aborted) setOptions(data);
    }).catch(err => {
      if (!controller.signal.aborted) setError(errorText(err));
    });
    return () => controller.abort();
  }, [section]);

  const increasing = adjusting && form.adjustment_type === "IN";
  const batches = options?.batches?.filter(row =>
    (increasing || row.available_qty > 0) && (!moving || row.expiry_date >= today)
    && (!loss || form.issue_type !== "EXPIRY" || row.expiry_date < today)) ?? [];
  const batch = batches.find(row => String(row.id) === form.batch);
  const branches = options?.branches.filter(row => row.id !== batch?.branch) ?? [];
  const field = key => ({
    name: key, value: form[key] ?? "", isRequired: true,
    onChange: e => {
      const value = e.target.value;
      setError("");
      setForm(prev => ({
        ...prev, [key]: value,
        ...(["issue_type", "adjustment_type"].includes(key) && { batch: "" }),
        ...(key === "batch" && { to_branch: "" }),
      }));
    },
  });
  const branchOptions = branches.map(row => <option key={row.id} value={row.id}>{row.name}</option>);
  const price = { type: "number", min: 0, step: "0.01", max: "99999999.99" };
  const blocked = !options || (creating && (!branches.length || !options.products.length))
    || (!creating && !batch) || (moving && !branches.length);

  async function submit(event) {
    event.preventDefault();
    if (blocked || saving) return;
    const { adjustment_type, issue_type, quantity, ...values } = form;
    let data;
    if (creating) {
      data = { ...values, batch_no: values.batch_no.trim(), quantity, available_qty: quantity };
    } else {
      const source = { branch: batch.branch, product: batch.product, batch: batch.id };
      if (adjusting) data = { ...source, adjustment_type, adjustment_qty: quantity, unit_price: batch.purchase_price, reason: form.reason.trim() };
      if (moving) data = { ...source, from_branch: batch.branch, to_branch: form.to_branch, quantity, unit_cost: batch.purchase_price };
      if (loss) data = { ...source, issue_type, quantity, unit_price: batch.purchase_price, expiry_date: batch.expiry_date, remarks: form.remarks };
    }
    setSaving(true);
    setError("");
    try {
      await api.post(report.endpoint, data);
      toast({ status: "success", title: "Inventory updated", duration: 3000 });
      onSaved();
      close();
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  }

  return (
    <AppModal isOpen title={report.action} size={{ base: "sm", md: "xl" }} onClose={saving ? () => {} : close}
      footer={<>
        <Button size={{ base: "sm", md: "md" }} variant="ghost" onClick={close} isDisabled={saving}>Cancel</Button>
        <Button size={{ base: "sm", md: "md" }} colorScheme="teal" type="submit" form="inventory-entry" isLoading={saving} isDisabled={blocked}>{report.action}</Button>
      </>}>
      <Stack as="form" id="inventory-entry" onSubmit={submit} spacing={4}>
        {!options && !error && <Text>Loading options…</Text>}
        {options && creating && <>
          {blocked && <Alert status="warning">An active branch and product are required.</Alert>}
          <SelectInput label="Branch" {...field("branch")}><option value="">Select branch</option>{branchOptions}</SelectInput>
          <SelectInput label="Product" {...field("product")}>
            <option value="">Select product</option>
            {options.products.map(row => <option key={row.id} value={row.id}>
              {[row.name, row.strength, row.manufacturer_name].filter(Boolean).join(" · ")}
            </option>)}
          </SelectInput>
          <SimpleGrid columns={{ base: 1, sm: 2 }} gap={4}>
            <TextInput label="Batch number" maxLength={50} {...field("batch_no")} />
            <TextInput label="Expiry date" type="date" min={today} {...field("expiry_date")} />
            <TextInput label="Purchase price (₹)" {...price} {...field("purchase_price")} />
            <TextInput label="MRP (₹)" {...price} {...field("mrp")} />
            <TextInput label="Sale price (₹)" {...price} max={form.mrp || price.max} {...field("sale_price")} />
          </SimpleGrid>
        </>}
        {options && !creating && <>
          {adjusting && <SelectInput label="Direction" {...field("adjustment_type")}>
            <option value="IN">Stock in</option><option value="OUT">Stock out</option>
          </SelectInput>}
          {loss && <SelectInput label="Reason" {...field("issue_type")}>
            <option value="DAMAGE">Damaged stock</option><option value="EXPIRY">Expired stock</option>
          </SelectInput>}
          <SelectInput label="Source batch" {...field("batch")}>
            <option value="">Select batch</option>
            {batches.map(row => <option key={row.id} value={row.id}>
              {row.product_name} · {row.batch_no} · {row.branch_name} · {row.available_qty} available
            </option>)}
          </SelectInput>
          {!batches.length && <Alert status="info">No eligible stock batches found.</Alert>}
          {batch && <Box fontSize="sm">{batch.product_name} · {batch.branch_name} · Expires {batch.expiry_date} · {batch.available_qty} available</Box>}
          {moving && <SelectInput label="Destination branch" {...field("to_branch")}>
            <option value="">Select destination</option>{branchOptions}
          </SelectInput>}
          {moving && !branches.length && <Alert status="warning">No other active branch is available.</Alert>}
          {adjusting && <TextInput label="Reason" maxLength={255} {...field("reason")} />}
          {loss && <TextInput label="Remarks" {...field("remarks")} isRequired={false} />}
        </>}
        {options && <TextInput type="number" min={creating ? 0 : 1} step={1}
          max={creating || increasing ? undefined : batch?.available_qty}
          label={creating ? "Opening quantity" : "Units"} {...field("quantity")} />}
        {batch && <Text fontSize="sm">Saving immediately {increasing ? "adds units to" : "removes units from"} this batch.
          {moving && " The destination receives them immediately."} Unit cost ₹{batch.purchase_price}.</Text>}
        {error && <Alert status="error">{error}</Alert>}
      </Stack>
    </AppModal>
  );
}

export default function InventoryAction({ report, onSaved, disabled }) {
  const [open, setOpen] = useState(false);
  return <>
    <AccentButton isDisabled={disabled} leftIcon={<FaPlus />} onClick={() => setOpen(true)}
      sx={{ width: { base: "100%", md: "auto" } }}>
      {report.action}
    </AccentButton>
    {open && <InventoryForm report={report} close={() => setOpen(false)} onSaved={onSaved} />}
  </>;
}
