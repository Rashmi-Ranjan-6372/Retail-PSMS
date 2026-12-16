import { useEffect, useState } from "react";
import { Alert, Box, Button, Flex, SimpleGrid, Stack, Text, useToast } from "@chakra-ui/react";
import { FaPlus } from "react-icons/fa";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { AccentButton, AppModal, SelectInput, TextInput } from "../../../components/common";
import { localDay } from "../../../utils/reporting";
import { money } from "../../shared/reports/metrics";
import { errorText } from "../../shared/records/errorText";
import { allRecords } from "../inventory/inventoryApi";
import { list } from "../masters/masterApi";
import { purchaseTotal } from "./catalog";

const blankLine = { qty: "1", free_qty: "0" };
const moneyField = { type: "number", step: "0.01", min: "0.01", max: "99999999.99" };

async function loadOptions(endpoint, signal, branchId) {
  const inBranch = row => !branchId || String(row.branch) === branchId;
  if (endpoint === ENDPOINTS.PURCHASES) {
    const [branches, suppliers, products] = await Promise.all(
      ["branches", "suppliers", "products"].map(key => list(key, true, signal)),
    );
    return { branches: branches.filter(row => !branchId || String(row.id) === branchId), suppliers, products };
  }
  if (endpoint === ENDPOINTS.PAYMENTS) {
    const bills = await allRecords(endpoint, signal);
    return { bills: bills.filter(row => inBranch(row) && Number(row.due_amount) > 0) };
  }
  const batches = await allRecords(ENDPOINTS.STOCK_BATCHES, signal);
  return { batches: batches.filter(row => inBranch(row) && row.supplier && row.available_qty > 0) };
}

function Method({ label, input }) {
  return <SelectInput label={label} {...input}>
    <option value="CASH">Cash</option>
    <option value="UPI">UPI</option>
    <option value="CARD">Card</option>
    <option value="BANK_TRANSFER">Bank transfer</option>
  </SelectInput>;
}

function Invoice({ options, form, field, lines, setLines }) {
  const [today] = useState(() => localDay(Date.now()));
  const suppliers = options.suppliers.filter(s => s.branches.includes(Number(form.branch)));
  function lineField(index, name) {
    return {
      name: name + "-" + index, isRequired: true, value: lines[index][name] ?? "",
      onChange: event => {
        const value = event.target.value;
        setLines(previous => previous.map((line, i) => i === index ? { ...line, [name]: value } : line));
      },
    };
  }
  return <>
    <SimpleGrid columns={{ base: 1, md: 2 }} gap={4}>
      <SelectInput label="Branch" {...field("branch")}>
        <option value="">Choose branch</option>
        {options.branches.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </SelectInput>
      <SelectInput label="Supplier" {...field("supplier")} isDisabled={!form.branch}>
        <option value="">Choose supplier</option>
        {suppliers.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </SelectInput>
      <TextInput label="Supplier invoice number" maxLength={50} {...field("reference_no")} />
      <Method label="Planned payment method" input={field("payment_method")} />
    </SimpleGrid>
    {form.branch && !suppliers.length && <Alert status="warning">No active supplier is assigned to this branch.</Alert>}
    {!options.products.length && <Alert status="warning">Add an active product before receiving stock.</Alert>}
    {lines.map((line, i) => (
      <Box key={i} borderWidth="1px" borderRadius="lg" p={3}>
        <Flex justify="space-between" align="center" mb={3}>
          <Text fontWeight="bold">Item {i + 1} · {money(purchaseTotal([line]))}</Text>
          {lines.length > 1 && <Button size="sm" variant="ghost" colorScheme="red"
            onClick={() => setLines(lines.filter((_, index) => index !== i))}>Remove</Button>}
        </Flex>
        <Stack spacing={4}>
          <SelectInput label="Product" {...lineField(i, "product")}>
            <option value="">Choose product</option>
            {options.products.map(row => <option key={row.id} value={row.id}>
              {[row.name, row.strength, row.manufacturer_name].filter(Boolean).join(" · ")}
            </option>)}
          </SelectInput>
          <SimpleGrid columns={{ base: 1, sm: 2, md: 3 }} gap={4}>
            <TextInput label="Batch number" maxLength={50} {...lineField(i, "batch_no")} />
            <TextInput label="Expiry date" type="date" min={today} {...lineField(i, "expiry_date")} />
            <TextInput label="Manufactured" type="date" max={today} {...lineField(i, "manufacture_date")} isRequired={false} />
            <TextInput label="Quantity" type="number" min={1} step={1} {...lineField(i, "qty")} />
            <TextInput label="Free units" type="number" min={0} step={1} {...lineField(i, "free_qty")} />
            <TextInput label="Unit cost (₹)" {...moneyField} {...lineField(i, "purchase_price")} />
            <TextInput label="MRP (₹)" {...moneyField} {...lineField(i, "mrp")} />
            <TextInput label="Sale price (₹)" {...moneyField} min={0} max={line.mrp || moneyField.max} {...lineField(i, "sale_price")} />
          </SimpleGrid>
        </Stack>
      </Box>
    ))}
    <Flex align="center" justify="space-between" wrap="wrap" gap={2}>
      <Button variant="outline" colorScheme="teal" leftIcon={<FaPlus />} onClick={() => setLines([...lines, blankLine])}>Add item</Button>
      <Text fontWeight="bold">Invoice total {money(purchaseTotal(lines))}</Text>
    </Flex>
    <Text fontSize="sm">Saving receives the stock and creates an unpaid bill in Purchase Payments.</Text>
  </>;
}

export function PurchaseForm({ branchId, report, onSaved, close }) {
  const purchase = report.endpoint === ENDPOINTS.PURCHASES;
  const payment = report.endpoint === ENDPOINTS.PAYMENTS;
  const [options, setOptions] = useState(null);
  const [lines, setLines] = useState([blankLine]);
  const [form, setForm] = useState(payment || purchase ? { payment_method: "CASH" } : { return_condition: "GOOD" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  useEffect(() => {
    const controller = new AbortController();
    loadOptions(report.endpoint, controller.signal, branchId).then(result => {
      if (controller.signal.aborted) return;
      setOptions(result);
      if (result.branches?.length === 1) setForm(prev => ({ ...prev, branch: String(result.branches[0].id) }));
    }).catch(err => {
      if (!controller.signal.aborted) setError(errorText(err));
    });
    return () => controller.abort();
  }, [report, branchId]);

  const field = name => ({
    name, isRequired: true, value: form[name] ?? "",
    onChange: event => {
      const value = event.target.value;
      setError("");
      setForm(prev => ({ ...prev, [name]: value, ...(name === "branch" && { supplier: "" }),
        ...(name === "payment" && { amount: "" }), ...(name === "batch" && { qty: "" }) }));
    },
  });
  const bill = options?.bills?.find(row => String(row.id) === form.payment);
  const batch = options?.batches?.find(row => String(row.id) === form.batch);
  const blocked = !options || (purchase ? !form.supplier : payment ? !bill : !batch);

  async function submit(event) {
    event.preventDefault();
    if (blocked || saving) return;
    setSaving(true);
    setError("");
    try {
      const endpoint = purchase ? report.endpoint : payment ? ENDPOINTS.PAYMENT_TRANSACTIONS : ENDPOINTS.POST_PURCHASE_RETURN;
      const data = purchase ? { ...form, items: lines.map(line => ({
        ...line, manufacture_date: line.manufacture_date || null,
      })) } : form;
      await api.post(endpoint, data);
      toast({ status: "success", title: purchase ? "Stock received" : payment ? "Payment recorded" : "Stock returned" });
      onSaved();
      close();
    } catch (err) {
      const items = err.response?.data?.items;
      const messages = Array.isArray(items) && items.some(item => typeof item === "object")
        ? items.flatMap((fields, index) => Object.entries(fields).map(([name, message]) =>
          "Item " + (index + 1) + " · " + name.replaceAll("_", " ") + " — " + message))
        : [];
      setError(messages.join(" ") || errorText(err));
      setSaving(false);
    }
  }

  return (
    <AppModal isOpen title={report.action} size={{ base: "sm", md: purchase ? "3xl" : "xl" }}
      onClose={saving ? () => {} : close} footer={<>
        <Button variant="ghost" onClick={close} isDisabled={saving}>Cancel</Button>
        <Button type="submit" form="purchase-entry" colorScheme="teal" isLoading={saving} isDisabled={blocked}>{report.action}</Button>
      </>}>
      <Stack as="form" id="purchase-entry" onSubmit={submit} spacing={4}>
        {!error && !options && <Text>Loading options…</Text>}
        {options && purchase && <Invoice {...{ options, form, field, lines, setLines }} />}
        {options?.bills && (options.bills.length ? <>
          <SelectInput label="Outstanding bill" {...field("payment")}>
            <option value="">Choose bill</option>
            {options.bills.map(row => <option key={row.id} value={row.id}>
              {row.payment_no} · {row.supplier_name} · {row.branch_name} · {money(row.due_amount)}
            </option>)}
          </SelectInput>
          {bill && <Text>Due {money(bill.due_amount)} · {bill.reference_no}</Text>}
          <TextInput label="Amount paid (₹)" {...moneyField} max={bill?.due_amount} {...field("amount")} />
          <Method label="Payment method" input={field("payment_method")} />
          <TextInput label="Payment reference" maxLength={100} {...field("reference_no")} isRequired={false} />
          <Text fontSize="sm">Record a payment already made to the supplier. No funds will be sent.</Text>
        </> : <Alert status="info">No outstanding supplier bills.</Alert>)}
        {options?.batches && (options.batches.length ? <>
          <SelectInput label="Supplier batch" {...field("batch")}>
            <option value="">Choose batch</option>
            {options.batches.map(row => <option key={row.id} value={row.id}>
              {row.product_name} · {row.batch_no} · {row.supplier_name} · {row.branch_name}
            </option>)}
          </SelectInput>
          {batch && <Text>{batch.available_qty} available · Unit cost {money(batch.purchase_price)}</Text>}
          <TextInput label="Units to return" type="number" min={1} step={1} max={batch?.available_qty} {...field("qty")} />
          <SelectInput label="Condition" {...field("return_condition")}>
            <option value="GOOD">Good</option><option value="DAMAGED">Damaged</option>
          </SelectInput>
          <TextInput label="Reason" maxLength={255} {...field("remarks")} />
          {batch && <Text>Return value {money(Number(batch.purchase_price) * Number(form.qty || 0))}. Saving deducts stock immediately. Bill balances stay unchanged.</Text>}
        </> : <Alert status="info">No supplier batches with available stock.</Alert>)}
        {error && <Alert status="error">{error}</Alert>}
      </Stack>
    </AppModal>
  );
}

export default function PurchaseAction({ report, onSaved, disabled }) {
  const [open, setOpen] = useState(false);
  return <>
    <AccentButton isDisabled={disabled} leftIcon={<FaPlus />} onClick={() => setOpen(true)}>{report.action}</AccentButton>
    {open && <PurchaseForm report={report} close={() => setOpen(false)} onSaved={onSaved} />}
  </>;
}
