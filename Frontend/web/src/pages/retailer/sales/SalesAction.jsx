import { ReplacementFields, ExchangeReview } from "./Exchange";
import SearchableSelect from "../../../components/common/inputs/SearchableSelect";
import { CashCalculator, PosScreen } from "./PosTools";
import { checkAvailability, getStatus, subscribe } from "../../../api/availability";
import useBillDraft from "./useBillDraft";
import { readDraft, clearDraft } from "./billDraft";
import { accountKey, useAccountKey, usePreference } from "../../../components/common/workspace/preferences";
import BillTools from "./BillTools";
import useAuth from "../../../hooks/useAuth";
import { useNavigate } from "react-router-dom";
import { formButton } from "../../../styles/components/buttons";
import { fieldGrid, responsiveForm } from "../../../styles/components/forms";
import { highlightRow } from "../../../styles/common/animations";
import DueAmount from "../../../components/common/typography/DueAmount";
import PreviousDues from "./PreviousDues";
import EntryChoices from "../inventory/EntryChoices";
import PrescriptionScanner from "./PrescriptionScanner";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Alert, AlertIcon, Box, Button, Checkbox, Flex, Grid, Input, Stack, Text, useToast } from "@chakra-ui/react";
import { FaExchangeAlt, FaPlus } from "react-icons/fa";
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
import ScanButton from "../racks/ScanButton";
import PickLocations from "./PickLocations";
import { belowCost, remainingStock, picksFor, returnLocations, estimatedProfit, addProduct, allocateLine, checkoutItems, checkoutMobile, checkoutTotal, previousTotal, invoiceDateTime, remainingInvoices, quantityLimit, stockByProduct } from "./catalog";

const byId = (rows, id) => rows?.find(row => String(row.id) === id);
const price = { type: "number", min: 0, step: "0.01" };

async function loadChoices(endpoint, signal, branchId, exchange = false) {
  const inBranch = row => !branchId || String(row.branch) === branchId;
  if (endpoint === ENDPOINTS.SALES) {
    const [branches, customers, batches] = await Promise.all([
      list("branches", true, signal), list("customers", true, signal),
      readCollection(api, ENDPOINTS.STOCK_BATCHES, signal, { sellable: true }),
    ]);
    return { branches: branches.filter(row => !branchId || String(row.id) === branchId), customers, batches };
  }
  const filters = endpoint === ENDPOINTS.SALES_RETURNS ? { for_return: true } : {};
  const sales = (await readCollection(api, ENDPOINTS.SALES, signal, filters)).filter(inBranch);
  if (endpoint === ENDPOINTS.RECEIPTS) {
    return { invoices: sales.filter(row => row.status === "COMPLETED" && row.customer && Number(row.outstanding) > 0) };
  }
  const returns = await allRecords(ENDPOINTS.SALES_RETURNS, signal);
  const batches = exchange ? await readCollection(api, ENDPOINTS.STOCK_BATCHES, signal, { sellable: true }) : [];
  return { invoices: remainingInvoices(sales, returns), batches };
}

function PaymentMethod({ field }) {
  return <SelectInput label="Payment method" {...field("payment_method")}>
    <option value="CASH">Cash</option><option value="UPI">UPI</option>
    <option value="CARD">Card</option><option value="BANK_TRANSFER">Bank transfer</option>
  </SelectInput>;
}

function VerifyPick({ branch, picks }) {
  const [checked, setChecked] = useState([]);
  const codes = picks.map(pick => pick.code).filter(Boolean);
  return <Flex align="center" gap={2} wrap="wrap">
    {checked.length < codes.length && <ScanButton label="Verify pick" branch={branch} onSelect={row => {
      if (!codes.includes(row.full_code)) return "Wrong location. Scan one of the listed picking locations.";
      setChecked(previous => [...new Set([...previous, row.full_code])]);
    }} />}
    {checked.length > 0 && <Text role="status">Verified · {checked.join(", ")}</Text>}
  </Flex>;
}

function Checkout({ added, setAdded, options, form, field, lines, setLines, query, setQuery, total, payable, products, allocations, onCustomer, onInclude, newMobile, cash, setCash, collect, children }) {
  const { role } = useAuth();
  const bill = useRef(null);
  useEffect(() => {
    if (!added.length || !bill.current) return;
    const ids = new Set(added.map(String));
    const animations = [];
    for (const row of bill.current.querySelectorAll("[data-bill-product]")) {
      if (!ids.has(row.dataset.billProduct)) continue;
      animations.push(highlightRow(row));
    }
    return () => animations.forEach(animation => animation?.cancel());
  }, [added]);
  const profit = role === "superadmin" ? estimatedProfit(allocations, total) : null;
  const choices = useMemo(() => [...products.values()].sort((a, b) => a.name.localeCompare(b.name)), [products]);
  const update = (index, change) => setLines(rows => rows.map((row, i) => i === index ? { ...row, ...change } : row));
  return (
    <Grid ref={bill} gap={5} alignItems="start" templateColumns={{ base: "minmax(0, 1fr)", lg: "minmax(0, 1fr) 21rem" }}>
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
              if (id) {
                if (!lines.length) setCash("");
                setAdded([id]);
                setLines(rows => addProduct(rows, products.get(id)));
              }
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
          return <Stack key={line.product} data-bill-product={line.product} spacing={3} borderWidth="1px" borderRadius="lg" p={{ base: 3, md: 4 }}>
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
                <PickLocations picks={picksFor(batch, units)} unit={product.stripSize ? "tablet" : unit} />
                {picksFor(batch, units)?.some(pick => pick.code) && <VerifyPick
                  branch={form.branch} picks={picksFor(batch, units)} key={JSON.stringify(picksFor(batch, units))} />}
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
          <Text>{form.dues ? "Remaining balance" : "Due on this invoice"} <DueAmount amount={form.partial ? payable - Number(form.paid_amount) : 0} /></Text>
        </Flex>
        {form.payment_method === "CASH" && lines.length > 0 && collect > 0 &&
          <CashCalculator amount={collect} cash={cash} setCash={setCash} />}
        {children}
      </Stack>
    </Grid>
  );
}

function Settlement({ options, form, field, receipt, exchange, products }) {
  const sale = byId(options.invoices, form.sales);
  const item = byId(sale?.items, form.item);
  if (!options.invoices.length) return <Alert status="info">
    {receipt ? "No customer invoices have an outstanding balance." : "No items are eligible for return within the 7-day window."}
  </Alert>;
  return <>
    {receipt ? (
      <SelectInput label="Invoice" {...field("sales")}>
        <option value="">Choose invoice</option>
        {options.invoices.map(row => <option key={row.id} value={row.id}>
          {row.invoice_no} · {row.customer_name || "Walk-in"} · {row.branch_name} · {money(row.outstanding)}
        </option>)}
      </SelectInput>
    ) : (
      <Stack spacing={2}>
        <Text fontSize="sm">Returns are allowed through the seventh day after the sale date.</Text>
        <SearchableSelect label="Invoice" placeholder="Search invoice number, customer or branch"
          value={form.sales || ""}
          options={options.invoices.map(row => ({
            value: String(row.id),
            label: [row.invoice_no, invoiceDateTime(row), row.customer_name || "Walk-in", row.branch_name, money(row.net_amount)].join(" · "),
          }))}
          onChange={value => field("sales").onChange({ target: { value } })} />
      </Stack>
    )}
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
      {exchange ? <>
        <Text fontSize="sm">The return reduces this invoice’s balance first. The remaining credit goes toward the replacement.</Text>
        {item && <>
          <ReplacementFields {...{ products, field, form }} />
          <PaymentMethod field={field} />
          <Text fontSize="sm">Payment method applies only to any extra amount collected.</Text>
        </>}
      </> : <Text fontSize="sm">The return reduces the outstanding balance first. Any remainder is recorded as a refund. No funds are transferred.</Text>}
    </>}
  </>;
}

export function Entry({ branchId, report, close, onSaved, exchange = false }) {
  const navigate = useNavigate();
  const [review, setReview] = useState(null);
  const checkout = report.endpoint === ENDPOINTS.SALES;
  const receipt = report.endpoint === ENDPOINTS.RECEIPTS;
  const [options, setOptions] = useState(null);
  const [mode, setMode] = useState(null);
  const [query, setQuery] = useState("");
  const [added, setAdded] = useState([]);
  const [lines, setLines] = useState([]);
  const [form, setForm] = useState({ payment_method: "CASH", discount: "0", paid_amount: "0", qty: "1" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const [full, setFull] = useState(false);
  const [cash, setCash] = useState("");
  const [recovered, setRecovered] = useState("");
  const account = useAccountKey();
  const [counter, setCounter] = usePreference("counter", "Main", true);
  const status = useSyncExternalStore(subscribe, getStatus);
  const queueKey = "pendingCash:" + account + ":";
  const [pending, setPending] = useState([]);
  const [syncError, setSyncError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const syncingNow = useRef(false);

  useEffect(() => {
    if (!checkout || !options || mode !== "manual") return;
    window.dispatchEvent(new CustomEvent("billing-ready", { detail: true }));
    return () => window.dispatchEvent(new CustomEvent("billing-ready", { detail: false }));
  }, [checkout, options, mode]);

  const readQueue = useCallback(() => {
    try {
      const keys = Object.keys(localStorage).filter(key => key.startsWith(queueKey));
      setPending(keys.map(key => JSON.parse(localStorage.getItem(key)))
        .filter(Boolean).sort((a, b) => a.time - b.time));
    } catch {
      setSyncError("Cannot read saved bills. Check browser storage before billing.");
    }
  }, [queueKey]);

  useEffect(() => {
    if (!checkout) return;
    queueMicrotask(readQueue);
    window.addEventListener("storage", readQueue);
    return () => window.removeEventListener("storage", readQueue);
  }, [checkout, readQueue]);

  const sync = useCallback(async () => {
    if (syncingNow.current || !pending.length) return;
    syncingNow.current = true;
    setSyncing(true);
    setSyncError("");
    try {
      for (const bill of pending) {
        const user = JSON.parse(localStorage.getItem("user") || "null");
        if (!user || accountKey(user) !== account) throw new Error("Account changed");
        const key = queueKey + bill.checkout_id;
        if (!localStorage.getItem(key)) continue;
        const payload = { ...bill };
        delete payload.summary;
        delete payload.time;
        const { data } = await api.post(ENDPOINTS.SALES, payload);
        if (!data.data?.invoice_no) throw new Error("Invoice not confirmed");
        localStorage.removeItem(key);
        toast({ status: "success", title: bill.counter + " · Synced " + data.data.invoice_no });
      }
    } catch (err) {
      setSyncError(err.message === "Account changed" ? "Reopen billing with the original account." :
        errorText(err) + " Check the first pending bill before retrying.");
    } finally {
      try {
        setOptions(await loadChoices(report.endpoint, undefined, branchId));
      } catch {
        setSyncError("Could not refresh stock. Reopen billing when connected.");
      }
      readQueue();
      syncingNow.current = false;
      setSyncing(false);
    }
  }, [account, pending, queueKey, readQueue, report.endpoint, branchId, toast]);

  useEffect(() => {
    if (!checkout || status || saving || syncError || !pending.length) return;
    const timer = setTimeout(sync, 300);
    return () => clearTimeout(timer);
  }, [checkout, status, pending, saving, sync, syncError]);

  const prefix = "unfinishedBill:" + account + ":";
  const draftKey = checkout && form.branch ? prefix + form.branch : "";
  const storageFailed = useBillDraft(draftKey, form, lines, query, saving);

  const openBranch = useCallback((branch, customers) => {
    const draft = readDraft(prefix + branch, branch, customers);
    setCash("");
    setLines(draft?.lines || []);
    setQuery(draft?.query || "");
    setForm({ branch, payment_method: "CASH", discount: "0", paid_amount: "0", ...draft?.form });
    let notice = draft ? "Unfinished bill recovered." : "";
    if (draft?.customerMissing) notice += " The original customer is unavailable.";
    setRecovered(notice);
  }, [prefix]);

  useEffect(() => {
    const controller = new AbortController();
    loadChoices(report.endpoint, controller.signal, branchId, exchange).then(data => {
      if (controller.signal.aborted) return;
      setOptions(data);
      if (data.branches?.length === 1) openBranch(String(data.branches[0].id), data.customers);
    }).catch(err => {
      if (!controller.signal.aborted) setError(errorText(err));
    });
    return () => controller.abort();
  }, [report, branchId, openBranch, exchange]);

  const field = name => ({
    name, isRequired: true,
    ...(["partial", "restock"].includes(name) ? { isChecked: Boolean(form[name]) } : { value: form[name] ?? "" }),
    onChange: event => {
      const target = event.target;
      const value = target.type === "checkbox" ? target.checked : target.value;
      setError("");
      if (name === "branch") return openBranch(value, options.customers);
      if (["partial", "payment_method", "paid_amount"].includes(name)) setCash("");
      setForm(prev => ({
        ...prev, [name]: value,
        ...(name === "sales" && { item: "", qty: "1", restock: false, paid_amount: byId(options.invoices, value)?.outstanding ?? "" }),
        ...(["sales", "item"].includes(name) && { replacement: "" }),
        ...(name === "replacement" && { replacementQty: "1" }),
        ...(name === "item" && { qty: "1", restock: false }),
      }));
    },
  });
  function onCustomer(search, customer) {
    setCash("");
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

  const original = exchange && byId(options?.invoices, form.sales);
  const stockBranch = exchange ? String(original?.branch || "") : form.branch;
  const products = useMemo(() => stockByProduct(remainingStock(options?.batches || [], pending), stockBranch, today), [options, stockBranch, today, pending]);
  const replacement = products.get(form.replacement);
  const allocations = lines.map(line => allocateLine(line, products));
  const total = checkoutTotal(allocations, form.discount);
  const losses = checkout ? belowCost(allocations, total) : [];
  const payable = Number((total + previousTotal(form.dues || [])).toFixed(2));
  const newMobile = checkout && form.branch && !form.customer ? checkoutMobile(form.search) : "";
  const collect = form.partial ? Number(form.paid_amount) : payable;
  const shortCash = form.payment_method === "CASH" && cash !== "" && Math.round(Number(cash) * 100) < Math.round(collect * 100);
  const needsReview = !!recovered && lines.length > 0;
  const canQueue = checkout && mode === "manual" && !form.customer && !newMobile && !form.partial
    && !form.dues && form.payment_method === "CASH" && !allocations.some(row => row.product?.prescriptionRequired);
  const blocked = syncing || (checkout && !counter.trim()) || !options || (checkout ? shortCash || needsReview || !lines.length || !!query.trim() || !form.branch || allocations.some(row => !row.parts.length) || total < 0
    || Boolean(form.search?.trim() && !form.customer && !newMobile)
    : !form.sales || (!receipt && !form.item) || (exchange && !replacement));

  async function submit(event) {
    event.preventDefault();
    if (blocked || saving) return;
    if (losses.length && !window.confirm("Below purchase cost: " + losses.join(", ") + ". Continue?")) return;
    let queuedBill;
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
      if (checkout) {
        payload.counter = counter.trim() || "Main";
        if (crypto.randomUUID) payload.checkout_id = crypto.randomUUID();
        else {
          const bytes = crypto.getRandomValues(new Uint8Array(16));
          const hex = Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("");
          payload.checkout_id = hex;
        }
        if (canQueue) queuedBill = payload;
        if (status || !navigator.onLine) {
          if (!canQueue) {
            setError("Offline billing supports walk-in cash sales without prescriptions only.");
            setSaving(false);
            return;
          }
          throw new Error("offline");
        }
      }
      if (exchange) {
        const { data } = await api.post(ENDPOINTS.SALES_EXCHANGE, {
          ...payload, payment_method,
          replacement: {
            product: replacement.id.split(":")[0], qty: form.replacementQty,
            loose_sale_allowed: Boolean(replacement.batches[0].loose_sale_allowed),
          },
          ...(review && { review }),
        });
        if (data.review) {
          setReview(data.review);
          setSaving(false);
          return;
        }
        toast({ status: "success", description: returnLocations(data), duration: 9000, isClosable: true, title: "Exchange saved · " + data.replacement_invoice });
        navigate("/sales/" + data.replacement_sale + "/bill");
        return;
      }
      const { data } = await api.post(checkout ? ENDPOINTS.SALES : receipt ? ENDPOINTS.COLLECT_RECEIPT : ENDPOINTS.POST_SALES_RETURN, payload);
      toast({ status: "success",
        description: checkout && data.customer_created ? "New customer saved in Masters → Customers." : returnLocations(data) || undefined,
        ...(data.rack_placements?.length && { duration: 9000, isClosable: true }),
        title: checkout ? "Sale saved · " + data.data.invoice_no
        : receipt ? "Receipt saved · " + data.receipt_no : "Return saved · Refund " + money(data.refund_amount) });
      if (checkout) {
        clearDraft(draftKey);
        onSaved(data.data);
        return;
      }
      onSaved?.();
      close();
    } catch (err) {
      if (queuedBill && (err.message === "offline" || ["ERR_NETWORK", "ECONNABORTED", "ETIMEDOUT"].includes(err.code))) {
        try {
          queuedBill.time = new Date().getTime();
          queuedBill.summary = allocations.map(row => row.product.name + " × " + row.qty).join(", ");
          localStorage.setItem(queueKey + queuedBill.checkout_id, JSON.stringify(queuedBill));
          readQueue();
          clearDraft(draftKey);
          resetBill();
          toast({ status: "warning", title: "Cash bill pending sync · No invoice confirmed yet" });
        } catch {
          setError("Could not save this bill locally. Check invoice history before retrying.");
        }
      } else setError(errorText(err));
      setSaving(false);
    }
  }
  function resetBill() {
    setCash("");
    setRecovered("");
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
    setCash("");
    setRecovered("");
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
        setAdded(items.map(item => item.product));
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
    return <PosScreen full={full} exit={() => setFull(false)}>
      <PageHeader title={mode === "manual" ? "Manual sale" : mode === "review" ? "Review prescription sale" : "Automatic sale"}>
        <OutlineButton sx={formButton} onClick={() => setFull(!full)} isDisabled={saving}>
          {full ? "Exit full screen" : "Full screen"}
        </OutlineButton>
        <OutlineButton sx={formButton} onClick={() => { setFull(false); setMode(null); }} isDisabled={saving}>Back</OutlineButton>
        <OutlineButton sx={formButton} onClick={close} isDisabled={saving}>Cancel</OutlineButton>
      </PageHeader>
      <Flex gap={3} align="center" wrap="wrap" mb={3}>
        <Text fontWeight="semibold">Billing counter</Text>
        <Input aria-label="Billing counter" maxLength={30} value={counter} w="12rem"
          onChange={event => setCounter(event.target.value)} isDisabled={saving || syncing} />
        {status && <Button size="sm" onClick={() => checkAvailability()}>Check connection</Button>}
      </Flex>
      {status && <Alert status="warning" mb={3}>Offline · Walk-in cash only. Keep this screen open. Invoices are confirmed after sync.</Alert>}
      {pending.length > 0 && <Stack mb={3} borderWidth="1px" borderRadius="lg" p={3}>
        <Text fontWeight="bold">{pending.length} cash bills pending on this device</Text>
        {pending.map(bill => <Flex key={bill.checkout_id} align="center" gap={3} wrap="wrap">
          <Text>{bill.counter} · {new Date(bill.time).toLocaleString()} · {money(bill.paid_amount)} · {bill.checkout_id.slice(0, 8)} · {bill.summary}</Text>
          {syncError && <Button size="xs" isDisabled={syncing} onClick={() => {
            if (window.confirm("Remove this local bill only after checking invoice history and reconciling the cash and stock?")) {
              localStorage.removeItem(queueKey + bill.checkout_id);
              readQueue();
              setSyncError("");
            }
          }}>Remove reconciled bill</Button>}
        </Flex>)}
        <Button size="sm" isLoading={syncing} isDisabled={saving || !!status} onClick={sync}>Sync now</Button>
      </Stack>}
      {syncError && <Alert status="error" mb={3}>{syncError}</Alert>}
      {!options && !error && <Text role="status">Loading options…</Text>}
      {!options && error && <Alert status="error">{error}</Alert>}
      {storageFailed && <Alert status="warning" mb={3}>Browser storage unavailable. Your bill may not be recovered.</Alert>}
      {needsReview && <Alert status="warning" mb={3} gap={3} flexWrap="wrap">
        <Text flex="1">{recovered} Check existing invoices, prices, dues and payment before completing this sale.</Text>
        <Button size="sm" onClick={() => setRecovered("")}>Keep bill</Button>
        <Button size="sm" isDisabled={saving} onClick={resetBill}>Discard bill</Button>
      </Alert>}
      {lines.length > 0 && !storageFailed && <Text mb={2} fontSize="sm">Draft saved in this tab · Reopen this branch to recover it.</Text>}
      {options && form.branch && <BillTools key={form.branch} form={form} lines={lines} query={query}
        restore={restoreBill} reset={resetBill} busy={saving} />}
      {options && <Box as="form" sx={responsiveForm} onSubmit={submit}>
        <Box as="fieldset" disabled={saving} minW={0} border={0}>
          <Checkout {...{ added, setAdded, options, form, field, lines, setLines, query, setQuery, total, payable, products, allocations, onCustomer, onInclude, newMobile, cash, setCash, collect }}>
            {losses.length > 0 && <Alert status="warning">Below purchase cost after discount · {losses.join(", ")}</Alert>}
            {error && <Alert status="error">{error}</Alert>}
            <AccentButton type="submit" sx={{ ...formButton, width: "100%" }} isDisabled={blocked} isLoading={saving}>
              {status ? "Save pending bill" : "Complete sale"} · {money(payable)}
            </AccentButton>
          </Checkout>
        </Box>
      </Box>}
    </PosScreen>;
  }

  const title = review ? "Review exchange" : exchange ? "Product exchange" : report.action;
  return <AppModal isOpen title={title} size="xl"
    onClose={saving ? () => {} : close} footer={<>
      {review && <Button variant="ghost" isDisabled={saving} onClick={() => { setReview(null); setError(""); }}>Edit</Button>}
      <Button variant="ghost" onClick={close} isDisabled={saving}>Cancel</Button>
      <Button type="submit" form="sales-entry" colorScheme="teal" isDisabled={blocked} isLoading={saving}>
        {review ? "Confirm exchange" : exchange ? "Review exchange" : receipt ? "Record receipt" : "Save return"}
      </Button>
    </>}>
    <Stack as="form" id="sales-entry" onSubmit={submit} spacing={4}>
      {!options && !error && <Text>Loading options…</Text>}
      {review ? <ExchangeReview review={review} sale={original} product={replacement} /> :
        options && <Box as="fieldset" disabled={saving} minW={0} border={0}>
          <Stack spacing={4}><Settlement {...{ options, form, field, receipt, exchange, products }} /></Stack>
        </Box>}
      {error && <Alert status="error">{error}</Alert>}
    </Stack>
  </AppModal>;
}

export default function SalesAction({ report, onSaved, disabled }) {
  const navigate = useNavigate();
  const [opener, setOpener] = useState(null);

  function openForm(event, exchange = false) {
    if (report.endpoint === ENDPOINTS.SALES) return navigate("/sales/new");
    event.currentTarget.blur();
    setOpener({ button: event.currentTarget, exchange });
  }

  function closeForm() {
    setOpener(null);
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) opener.button.focus();
    });
  }

  return <>
    <AccentButton isDisabled={disabled} leftIcon={<FaPlus />} onClick={openForm}>{report.action}</AccentButton>
    {report.endpoint === ENDPOINTS.SALES_RETURNS && <OutlineButton isDisabled={disabled} leftIcon={<FaExchangeAlt />}
      onClick={event => openForm(event, true)}>Product exchange</OutlineButton>}
    {opener && <Entry exchange={opener.exchange} report={report} close={closeForm} onSaved={onSaved} />}
  </>;
}
