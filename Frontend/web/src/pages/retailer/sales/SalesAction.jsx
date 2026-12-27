import BillTools from "./BillTools";
import useAuth from "../../../hooks/useAuth";
import { useNavigate } from "react-router-dom";
import { formButton } from "../../../styles/components/buttons";
import { fieldGrid, responsiveForm } from "../../../styles/components/forms";
import PreviousDues from "./PreviousDues";
import EntryChoices from "../inventory/EntryChoices";
import PrescriptionScanner from "./PrescriptionScanner";
import { useEffect, useMemo, useState } from "react";
import { Alert, AlertIcon, Box, Button, Checkbox, Flex, Grid, Input, Stack, Text, useToast } from "@chakra-ui/react";
import { FaPlus } from "react-icons/fa";
import api from "../../../api/api";
import { readCollection } from "../../../api/collection";
import { ENDPOINTS } from "../../../api/endpoints";
import { AccentButton, AppModal, OutlineButton, PageHeader, SelectInput, TextInput } from "../../../components/common";
import { localDay } from "../../../utils/reporting";
import { money } from "../../shared/reports/metrics";
import { errorText } from "../../shared/records/errorText";
import { allRecords } from "../inventory/inventoryApi";
import { list } from "../masters/masterApi";
import CustomerSearch, { ProductSearch } from "./SaleSearch";
import { estimatedProfit, addProduct, allocateLine, checkoutItems, checkoutMobile, checkoutTotal, previousTotal, invoiceDateTime, remainingInvoices, quantityLimit, stockByProduct } from "./catalog";

const byId = (rows, id) => rows?.find(row => String(row.id) === id);
const price = { type: "number", min: 0, step: "0.01" };

async function loadChoices(endpoint, signal, branchId) {
  const inBranch = row => !branchId || String(row.branch) === branchId;
  if (endpoint === ENDPOINTS.SALES) {
    const [branches, customers, batches] = await Promise.all([
      list("branches", true, signal), list("customers", true, signal),
      readCollection(api, ENDPOINTS.STOCK_BATCHES, signal, { sellable: true }),
    ]);
    return { branches: branches.filter(row => !branchId || String(row.id) === branchId), customers, batches };
  }
  const sales = (await allRecords(ENDPOINTS.SALES, signal)).filter(inBranch);
  if (endpoint === ENDPOINTS.RECEIPTS) {
    return { invoices: sales.filter(row => row.status === "COMPLETED" && row.customer && Number(row.outstanding) > 0) };
  }
  return { invoices: remainingInvoices(sales, await allRecords(ENDPOINTS.SALES_RETURNS, signal)) };
}

function PaymentMethod({ field }) {
  return <SelectInput label="Payment method" {...field("payment_method")}>
    <option value="CASH">Cash</option><option value="UPI">UPI</option>
    <option value="CARD">Card</option><option value="BANK_TRANSFER">Bank transfer</option>
  </SelectInput>;
}

function Checkout({ options, form, field, lines, setLines, query, setQuery, total, payable, products, allocations, onCustomer, onInclude, newMobile, children }) {
  const { role } = useAuth();
  const profit = role === "superadmin" ? estimatedProfit(allocations, total) : null;
  const choices = useMemo(() => [...products.values()].sort((a, b) => a.name.localeCompare(b.name)), [products]);
  const update = (index, change) => setLines(rows => rows.map((row, i) => i === index ? { ...row, ...change } : row));
  return (
    <Grid gap={5} alignItems="start" templateColumns={{ base: "minmax(0, 1fr)", lg: "minmax(0, 1fr) 21rem" }}>
      <Stack spacing={4} minW={0}>
        <Grid {...fieldGrid}>
          <SelectInput label="Branch" {...field("branch")}>
            <option value="">Choose branch</option>
            {options.branches.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </SelectInput>
          <CustomerSearch key={form.branch} customers={options.customers} branch={form.branch}
            query={form.search || ""} onChange={onCustomer} />
        </Grid>
        {options.customers.filter(row => String(row.customer.id) === form.customer && row.credit_limit != null)
          .map(row => <Text key={row.id} fontSize="sm">Credit limit {money(row.credit_limit)}</Text>)}
        {form.customer && form.branch && <PreviousDues key={form.branch + "-" + form.customer}
          customer={form.customer} branch={form.branch} included={!!form.dues} onInclude={onInclude}
          currentDue={form.partial ? total - Number(form.paid_amount) : 0} />}
        {newMobile ? (
          <Stack spacing={3} borderWidth="1px" borderRadius="lg" p={3}>
            <Text role="status" fontSize="sm">Complete the sale to save {newMobile} in Masters → Customers for this branch.</Text>
            <TextInput label="Customer name (optional)" {...field("customer_name")} isRequired={false} maxLength={150} />
          </Stack>
        ) : form.search?.trim() && !form.customer && (
          <Text fontSize="sm">Select a customer, enter a new 10-digit mobile number or clear the field for a walk-in sale.</Text>
        )}
        {form.branch && !choices.length && <Alert status="info">No unexpired stock is available at this branch.</Alert>}
        {form.branch && choices.length > 0 && <>
          <ProductSearch key={form.branch} choices={choices} lines={lines} query={query}
            onChange={(text, id) => {
              setQuery(id ? "" : text);
              if (id) setLines(rows => addProduct(rows, products.get(id)));
            }} />
          <Text fontSize="xs">Select again to add one more. Use ↑ ↓ to choose and Enter to add.</Text>
        </>}
        {lines.map((line, index) => {
          const { product, parts, paise, qty: unitsSold } = allocations[index];
          if (!product) return <Alert key={line.product} status="error" gap={2}>
            No unexpired stock remains for {line.name || "this item"}.
            <Button type="button" onClick={() => setLines(rows => rows.filter(row => row.product !== line.product))}>
              Remove
            </Button>
          </Alert>;
          const qty = Number(line.qty);
          const limit = quantityLimit(product, line);
          const strip = line.sellAs === "strip";
          const unit = strip ? "strip" : product.stripSize ? "tablet" : product.batches[0].loose_sale_allowed ? "piece" : "pack";
          const change = value => update(index, { qty: String(value) });
          return <Stack key={line.product} spacing={3} borderWidth="1px" borderRadius="lg" p={{ base: 3, md: 4 }}>
            <Flex align="baseline" justify="space-between" gap={2} wrap="wrap">
              <Text fontSize="md" fontWeight="bold" overflowWrap="anywhere">{product.name}</Text>
              <Text fontSize="lg" fontWeight="bold">{parts.length ? money(paise / 100) : "—"}</Text>
            </Flex>
            {product.prescriptionRequired && (
              <Alert status="warning" role="alert" borderRadius="md" px={3} py={2} fontSize="sm">
                <AlertIcon />
                <Box>
                  <Text fontWeight="bold">Prescription required</Text>
                  <Text>Check the prescription before completing this sale.</Text>
                </Box>
              </Alert>
            )}
            {product.stripSize && (
              <Stack spacing={2}>
                <Flex align="center" gap={3} wrap="wrap">
                  <Box flex="1 1 10rem" minW={0}>
                    <SelectInput label="Sell as" name={"unit-" + index} value={line.sellAs || "tablet"}
                      onChange={event => update(index, { sellAs: event.target.value, qty: "1" })}>
                      <option value="tablet">Tablet</option>
                      <option value="strip" disabled={!product.fullStrips}>Strip ({product.stripSize} tablets)</option>
                    </SelectInput>
                  </Box>
                  <Text fontSize="sm">1 strip = {product.stripSize} tablets</Text>
                </Flex>
                {!product.fullStrips && <Text fontSize="sm">No whole strip available in the next batch.</Text>}
              </Stack>
            )}
            <Flex justify="space-between" align="center" wrap="wrap" gap={2}>
              <Flex align="center" wrap="wrap" gap={2}>
                <Text as="label" htmlFor={"sale-qty-" + index} fontSize="sm" fontWeight="semibold">Quantity ({unit}s)</Text>
                <Flex align="center" gap={1}>
                  <Button type="button" aria-label={"Decrease " + product.name} isDisabled={qty <= 1}
                    onClick={() => change(qty - 1)}>−</Button>
                  <Input id={"sale-qty-" + index} name={"qty-" + index} value={line.qty} isRequired
                    w="5rem" px={1} textAlign="center" type="number" step={1} min={1} max={limit}
                    onFocus={event => event.target.select()} onChange={event => change(event.target.value)} />
                  <Button type="button" aria-label={"Increase " + product.name} isDisabled={qty >= limit}
                    onClick={() => change(qty + 1)}>+</Button>
                </Flex>
              </Flex>
              <Button type="button" variant="ghost" size="sm" colorScheme="red"
                onClick={() => setLines(lines.filter((_, i) => i !== index))}>Remove</Button>
            </Flex>
            <Stack spacing={1} borderTopWidth="1px" pt={2} fontSize="sm">
              <Text>{product.available} {product.stripSize ? "tablets" : unit + "s"} available · Earliest expiry first</Text>
              {product.stripSize && parts.length > 0 && (
                <Text fontWeight="semibold" aria-live="polite">
                  Selling {unitsSold} tablets · Remaining after sale {product.available - unitsSold} tablets
                </Text>
              )}
              {parts.map(({ batch, units }) => <Flex key={batch.id} wrap="wrap" justify="space-between" columnGap={3}>
                <Text>Batch {batch.batch_no}</Text>
                <Text>Expires {batch.expiry_date}</Text>
                <Text fontWeight="semibold">{strip ? units / product.stripSize : units} × {money(strip ? Math.round(Number(batch.sale_price) * 100) * product.stripSize / 100 : batch.sale_price)} per {unit}</Text>
              </Flex>)}
              {!parts.length && <Alert status="error">Enter a whole quantity from 1 to {limit}.</Alert>}
            </Stack>
          </Stack>;
        })}
      </Stack>
      <Stack as="section" aria-label="Payment" spacing={4} borderWidth="1px" borderRadius="lg"
        p={{ base: 3, md: 5 }} minW={0} sx={{ "@media (min-width: 62em) and (min-height: 48em)": { position: "sticky", top: "5rem" } }}>
        <Text as="h2" fontSize="lg" fontWeight="bold">Payment</Text>
        <Grid {...fieldGrid}>
          <TextInput label="Invoice discount (₹)" {...price} max={checkoutTotal(allocations, 0)} {...field("discount")} />
          <PaymentMethod field={field} />
        </Grid>
        {(form.customer || newMobile) && <>
          <Checkbox {...field("partial")} isRequired={false}>Leave an outstanding balance</Checkbox>
          {form.partial && <TextInput label="Collected now (₹)" {...price} max={payable} {...field("paid_amount")} />}
        </>}
        <Flex direction="column" gap={2} borderTopWidth="1px" pt={3} fontWeight="bold">
          <Text>Invoice total {money(total)}</Text>
          {profit !== null && <Text fontSize="sm">Estimated gross profit {money(profit)}</Text>}
          {form.dues && <Text>Combined total {money(payable)}</Text>}
          <Text>{form.dues ? "Remaining balance" : "Due on this invoice"} {money(form.partial ? payable - Number(form.paid_amount) : 0)}</Text>
        </Flex>
        {children}
      </Stack>
    </Grid>
  );
}

function Settlement({ options, form, field, receipt }) {
  const sale = byId(options.invoices, form.sales);
  const item = byId(sale?.items, form.item);
  if (!options.invoices.length) return <Alert status="info">
    {receipt ? "No customer invoices have an outstanding balance." : "No invoiced units are left to return."}
  </Alert>;
  return <>
    <SelectInput label="Invoice" {...field("sales")}>
      <option value="">Choose invoice</option>
      {options.invoices.map(row => <option key={row.id} value={row.id}>
        {row.invoice_no} · {!receipt && invoiceDateTime(row) + " · "}{row.customer_name || "Walk-in"} · {row.branch_name} · {money(receipt ? row.outstanding : row.net_amount)}
      </option>)}
    </SelectInput>
    {sale && !receipt && <Text fontSize="sm">Invoice date and time · {invoiceDateTime(sale)}</Text>}
    {sale && <Text fontWeight="bold">Outstanding {money(sale.outstanding)}</Text>}
    {receipt ? <>
      <TextInput label="Amount received (₹)" {...price} min="0.01" max={sale?.outstanding} {...field("paid_amount")} />
      <PaymentMethod field={field} />
      <TextInput label="Remarks" maxLength={255} {...field("remarks")} isRequired={false} />
      <Text fontSize="sm">Record funds already received from the customer.</Text>
    </> : <>
      <SelectInput label="Invoice item" {...field("item")}>
        <option value="">Choose item</option>
        {sale?.items.map(row => <option key={row.id} value={row.id}>
          {row.product_name} · {row.batch_no} · {row.remaining} returnable
        </option>)}
      </SelectInput>
      <TextInput label="Units to return" type="number" min={1} max={item?.remaining} step={1} {...field("qty")} />
      <TextInput label="Return reason" maxLength={255} {...field("reason")} />
      <Checkbox {...field("restock")} isRequired={false}>Suitable for resale. Restore available stock.</Checkbox>
      <Text fontSize="sm">The return reduces the outstanding balance first. Any remainder is recorded as a refund. No funds are transferred.</Text>
    </>}
  </>;
}

export function Entry({ branchId, report, close, onSaved }) {
  const checkout = report.endpoint === ENDPOINTS.SALES;
  const receipt = report.endpoint === ENDPOINTS.RECEIPTS;
  const [options, setOptions] = useState(null);
  const [mode, setMode] = useState(null);
  const [query, setQuery] = useState("");
  const [lines, setLines] = useState([]);
  const [form, setForm] = useState({ payment_method: "CASH", discount: "0", paid_amount: "0", qty: "1" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  useEffect(() => {
    const controller = new AbortController();
    loadChoices(report.endpoint, controller.signal, branchId).then(data => {
      if (controller.signal.aborted) return;
      setOptions(data);
      if (data.branches?.length === 1) setForm(prev => ({ ...prev, branch: String(data.branches[0].id) }));
    }).catch(err => {
      if (!controller.signal.aborted) setError(errorText(err));
    });
    return () => controller.abort();
  }, [report, branchId]);

  const field = name => ({
    name, isRequired: true,
    ...(["partial", "restock"].includes(name) ? { isChecked: Boolean(form[name]) } : { value: form[name] ?? "" }),
    onChange: event => {
      const target = event.target;
      const value = target.type === "checkbox" ? target.checked : target.value;
      setError("");
      if (name === "branch") { setLines([]); setQuery(""); }
      setForm(prev => ({
        ...prev, [name]: value,
        ...(name === "branch" && { customer: "", search: "", customer_name: "", partial: false, dues: null }),
        ...(name === "sales" && { item: "", qty: "1", restock: false, paid_amount: byId(options.invoices, value)?.outstanding ?? "" }),
        ...(name === "item" && { qty: "1", restock: false }),
      }));
    },
  });
  function onCustomer(search, customer) {
    setError("");
    setForm(prev => ({ ...prev, search, customer, customer_name: "", dues: null, partial: false, paid_amount: "0" }));
  }
  function onInclude(dues) {
    setForm(prev => ({ ...prev, dues }));
  }
  const [today, setToday] = useState(() => localDay(Date.now()));
  useEffect(() => {
    if (!checkout) return;
    const refreshDay = () => setToday(localDay(Date.now()));
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    const timer = setTimeout(refreshDay, midnight.getTime() - Date.now());
    window.addEventListener("focus", refreshDay);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refreshDay);
    };
  }, [checkout, today]);

  const products = useMemo(() => stockByProduct(options?.batches || [], form.branch, today), [options, form.branch, today]);
  const allocations = lines.map(line => allocateLine(line, products));
  const total = checkoutTotal(allocations, form.discount);
  const payable = Number((total + previousTotal(form.dues || [])).toFixed(2));
  const newMobile = checkout && form.branch && !form.customer ? checkoutMobile(form.search) : "";
  const blocked = !options || (checkout ? !lines.length || !!query.trim() || !form.branch || allocations.some(row => !row.parts.length) || total < 0
    || Boolean(form.search?.trim() && !form.customer && !newMobile)
    : !form.sales || (!receipt && !form.item));

  async function submit(event) {
    event.preventDefault();
    if (blocked || saving) return;
    setSaving(true);
    setError("");
    const { branch, customer, paid_amount, payment_method, discount, sales, remarks, item, qty, reason, restock } = form;
    try {
      const payload = checkout ? {
        branch, customer: customer || null, payment_method, items: checkoutItems(allocations), discount,
        ...(newMobile && { customer_mobile: newMobile, customer_name: form.customer_name || "" }),
        ...(form.dues && { include_dues: form.dues.map(({ invoice_no, outstanding }) => ({ invoice_no, outstanding })) }),
        paid_amount: (customer || newMobile) && form.partial ? paid_amount : payable.toFixed(2),
      } : receipt ? { sales, paid_amount, payment_method, remarks } : { sales, item, qty, reason, restock: Boolean(restock) };
      const { data } = await api.post(checkout ? ENDPOINTS.SALES : receipt ? ENDPOINTS.COLLECT_RECEIPT : ENDPOINTS.POST_SALES_RETURN, payload);
      toast({ status: "success",
        description: checkout && data.customer_created ? "New customer saved in Masters → Customers." : undefined,
        title: checkout ? "Sale saved · " + data.data.invoice_no
        : receipt ? "Receipt saved · " + data.receipt_no : "Return saved · Refund " + money(data.refund_amount) });
      if (checkout) {
        onSaved(data.data);
        return;
      }
      onSaved?.();
      close();
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  }
  function resetBill() {
    setForm({ branch: form.branch, payment_method: "CASH", discount: "0", paid_amount: "0" });
    setLines([]);
    setQuery("");
    setError("");
  }

  async function restoreBill(draft) {
    const current = await loadChoices(report.endpoint, undefined, branchId);
    if (draft.form.branch !== form.branch || !byId(current.branches, form.branch)) {
      throw new Error("Choose the original branch to resume this bill.");
    }
    const customer = draft.form.customer;
    if (customer && !current.customers.some(row => String(row.customer.id) === customer &&
      (!row.branch || String(row.branch) === form.branch))) {
      throw new Error("This customer is no longer available at this branch.");
    }
    setOptions(current);
    setForm({ ...draft.form, dues: null, paid_amount: "0", partial: false });
    setLines(draft.lines);
    setQuery(draft.query || "");
    setError("");
  }

  if (checkout && !mode) {
    return <AppModal isOpen title="New sale" size="3xl" onClose={close}
      footer={<OutlineButton sx={formButton} onClick={close}>Cancel</OutlineButton>}>
      <EntryChoices sale onSelect={setMode} />
    </AppModal>;
  }

  if (checkout && mode === "automatic" && options) {
    return <PrescriptionScanner key={form.branch} branch={form.branch} products={products} lines={lines}
      close={close} back={() => setMode(null)} onAdd={items => {
        setLines(current => [...current, ...items]);
        setMode("review");
      }}>
      <SelectInput label="Branch" {...field("branch")}>
        <option value="">Choose branch</option>
        {options.branches.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </SelectInput>
    </PrescriptionScanner>;
  }

  if (checkout) {
    return <Box minW={0}>
      <PageHeader title={mode === "manual" ? "Manual sale" : mode === "review" ? "Review prescription sale" : "Automatic sale"}>
        <OutlineButton sx={formButton} onClick={() => setMode(null)} isDisabled={saving}>Back</OutlineButton>
        <OutlineButton sx={formButton} onClick={close} isDisabled={saving}>Cancel</OutlineButton>
      </PageHeader>
      {!options && !error && <Text role="status">Loading options…</Text>}
      {!options && error && <Alert status="error">{error}</Alert>}
      {options && form.branch && <BillTools key={form.branch} form={form} lines={lines} query={query}
        restore={restoreBill} reset={resetBill} busy={saving} />}
      {options && <Box as="form" sx={responsiveForm} onSubmit={submit}>
        <Checkout {...{ options, form, field, lines, setLines, query, setQuery, total, payable, products, allocations, onCustomer, onInclude, newMobile }}>
          {error && <Alert status="error">{error}</Alert>}
          <AccentButton type="submit" sx={{ ...formButton, width: "100%" }} isDisabled={blocked} isLoading={saving}>
            Complete sale · {money(payable)}
          </AccentButton>
        </Checkout>
      </Box>}
    </Box>;
  }

  return <AppModal isOpen title={report.action} size="xl"
    onClose={saving ? () => {} : close} footer={<>
      <Button variant="ghost" onClick={close} isDisabled={saving}>Cancel</Button>
      <Button type="submit" form="sales-entry" colorScheme="teal" isDisabled={blocked} isLoading={saving}>
        {receipt ? "Record receipt" : "Save return"}
      </Button>
    </>}>
    <Stack as="form" id="sales-entry" onSubmit={submit} spacing={4}>
      {!options && !error && <Text>Loading options…</Text>}
      {options && <Settlement {...{ options, form, field, receipt }} />}
      {error && <Alert status="error">{error}</Alert>}
    </Stack>
  </AppModal>;
}

export default function SalesAction({ report, onSaved, disabled }) {
  const navigate = useNavigate();
  const [opener, setOpener] = useState(null);

  function openForm(event) {
    if (report.endpoint === ENDPOINTS.SALES) return navigate("/sales/new");
    event.currentTarget.blur();
    setOpener(event.currentTarget);
  }

  function closeForm() {
    setOpener(null);
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) opener.focus();
    });
  }

  return <>
    <AccentButton isDisabled={disabled} leftIcon={<FaPlus />} onClick={openForm}>{report.action}</AccentButton>
    {opener && <Entry report={report} close={closeForm} onSaved={onSaved} />}
  </>;
}
