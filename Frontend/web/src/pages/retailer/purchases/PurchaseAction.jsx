import { ReceiptLocation } from "../racks/RackTools";
import { receivingOptions } from "../racks/rackApi";
import { receiptPlan } from "../racks/storage";
import { useCreateAction } from "../../../components/common/workspace/actions";
import PriceHistory from "./PriceHistory";
import { responsiveForm, fieldGrid, formActions } from "../../../styles/components/forms";
import { AccentButton, OutlineButton } from "../../../components/common/buttons";
import { formButton, removeButton } from "../../../styles/components/buttons";
import { SEARCH_THRESHOLD } from "../../../components/common/inputs/SelectInput";
import { memo, useCallback, useMemo, useEffect, useRef, useState } from "react";
import { Alert, Box, Checkbox, Flex, Grid, Stack, Text, useToast } from "@chakra-ui/react";
import { useNavigate } from "react-router-dom";
import { FaPlus } from "react-icons/fa";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { AppModal, PageHeader, SelectInput, TextArea, TextInput } from "../../../components/common";
import { localDay } from "../../../utils/reporting";
import { tableDate } from "../../../components/common/table/presentation";
import { money } from "../../shared/reports/metrics";
import { errorText } from "../../shared/records/errorText";
import { allRecords } from "../inventory/inventoryApi";
import { list } from "../masters/masterApi";
import MasterForm from "../masters/MasterForm";
import EntryChoices from "../inventory/EntryChoices";
import InvoiceScanner from "./InvoiceScanner";
import { packSalePrice, invoiceLines, purchasePayload, purchaseTotal, suggestInvoiceRates, supplierForScan, supplierDetails, scannedSupplier, supplierDisplay } from "./catalog";

const blankLine = { qty: "1", free_qty: "0", discount: "0", gst: "0", loose_sale_allowed: "false", units_per_pack: "1" };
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
  return { batches: batches.filter(row => inBranch(row) && row.supplier && row.available_qty > 0 && row.expiry_date >= localDay(Date.now())) };
}

function Method({ label, input }) {
  return <SelectInput label={label} {...input}>
    <option value="CASH">Cash</option>
    <option value="UPI">UPI</option>
    <option value="CARD">Card</option>
    <option value="BANK_TRANSFER">Bank transfer</option>
  </SelectInput>;
}

// Keep large catalogues out of the DOM until a product selector is opened.
const ProductPicker = memo(function ProductPicker({ index, products, value, setLines }) {
  const [focused, setFocused] = useState(false);
  const selected = products.get(String(value));
  const choices = focused ? products.values() : selected ? [selected] : [];
  return (
    <SelectInput searchable={products.size >= SEARCH_THRESHOLD} label="Product" name={"product-" + index} isRequired value={value || ""}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      onChange={event => {
        const product = event.target.value;
        setLines(previous => previous.map((line, i) => i === index ? { ...line, product } : line));
      }}>
      <option value="">Choose product</option>
      {Array.from(choices, product => <option key={product.id} value={product.id}>{product.label}</option>)}
    </SelectInput>
  );
});

// Editing one line leaves the other rows and their inputs untouched.
const InvoiceLine = memo(function InvoiceLine({
  plan, required, line, index: i, canRemove, branch, supplier, products, setLines, scan, today, setReviewed, createProduct,
}) {
  const salePrice = packSalePrice(line);

  function updateLine(index, changes) {
    setLines(previous => previous.map((item, idx) => idx === index ? { ...item, ...changes } : item));
  }

  function lineField(index, name) {
    return {
      name: name + "-" + index, isRequired: true, value: line[name] ?? "",
      onChange: event => {
        const value = event.target.value;
        updateLine(index, { [name]: value });
      },
    };
  }
  const missingFields = [["amount", "printed amount"], ["discount", "discount"], ["gst", "GST"]]
    .filter(([field]) => line[field] == null || line[field] === "")
    .map(([, label]) => label);
  return (
    <Box borderWidth="1px" borderRadius="lg" p={{ base: 3, md: scan ? 5 : 3 }} bg={scan ? "var(--chakra-colors-chakra-body-bg)" : undefined}>
      <Flex justify="space-between" align="center" mb={3} wrap="wrap" gap={2}>
        <Text fontWeight="bold">Item {i + 1} · {money(purchaseTotal([line]))}</Text>
        {canRemove && <OutlineButton sx={removeButton}
          onClick={() => { setReviewed(false); setLines(previous => previous.filter((_, index) => index !== i)); }}>Remove</OutlineButton>}
      </Flex>
      <Stack spacing={4}>
        {line.name && <Text>Invoice · <strong>{line.name}</strong> · {line.unit} · HSN {line.hsn || "—"}</Text>}
        {scan && line.name && missingFields.length > 0 &&
          <Alert status="warning">Check the bill for missing {missingFields.join(", ")}.</Alert>}
        {line.expiry_date && line.expiry_date < today && <Alert status="error">Expired batch. Remove this line or correct the expiry date.</Alert>}
        {line.name && !line.product && <Alert status="warning">No unique match. Select the correct product or create it in Masters.</Alert>}
        {line.amount && Math.abs(Number(line.amount) - Number(line.purchase_price) * Number(line.qty)) > 0.01 &&
          <Alert status="warning">Printed line amount {line.amount} differs from quantity × rate.</Alert>}
        <Flex gap={3} align="center" wrap="wrap">
          <Box flex="1 1 13rem" minW={0}>
            <ProductPicker index={i} products={products} value={line.product} setLines={setLines} />
          </Box>
          {!line.product && <OutlineButton sx={formButton} type="button"
            leftIcon={<FaPlus />} onClick={() => createProduct(line)}>Create Product</OutlineButton>}
        </Flex>
        <Grid {...fieldGrid}>
          <TextInput label="Batch number" maxLength={50} {...lineField(i, "batch_no")} />
          <TextInput label="Expiry date" type="date" min={today} {...lineField(i, "expiry_date")} />
          <TextInput label="Packs received" type="number" min={1} step={1} {...lineField(i, "qty")} />
          <TextInput label="Free packs" type="number" min={0} step={1} {...lineField(i, "free_qty")} />
          <TextInput label="Pack rate (₹)" {...moneyField} {...lineField(i, "purchase_price")} />
          <TextInput label="Pack MRP (₹)" {...moneyField} {...lineField(i, "mrp")} />
          <Stack spacing={1}>
            <TextInput label="Pack sale price (₹)" {...moneyField} min={0} max={line.mrp || moneyField.max}
              {...lineField(i, "sale_price")} value={salePrice} onFocus={event => event.target.select()} />
            <Checkbox size="sm" isChecked={line.sale_price == null} onChange={event => {
              setReviewed(false);
              updateLine(i, { sale_price: event.target.checked ? undefined : salePrice });
            }}>
              Same as MRP
            </Checkbox>
          </Stack>
          <TextInput label="Discount %" type="number" min={0} max={100} step="0.01" {...lineField(i, "discount")} />
          <TextInput label="GST %" type="number" min={0} max={100} step="0.01" {...lineField(i, "gst")} />
          <Stack spacing={1}>
            <Checkbox isChecked={line.loose_sale_allowed === "true"} onChange={event => {
              setReviewed(false);
              updateLine(i, event.target.checked
                ? { loose_sale_allowed: "true", units_per_pack: "" }
                : { loose_sale_allowed: "false", units_per_pack: "1" });
            }}>
              Allow loose sales
            </Checkbox>
            <Text fontSize="sm">
              {line.loose_sale_allowed === "true" ? "Sell packs or individual pieces" : "Full packs only"}
            </Text>
          </Stack>
          {line.loose_sale_allowed === "true" &&
            <TextInput label="Pieces per pack" type="number" min={2} max={10000} step={1} {...lineField(i, "units_per_pack")} />}
        </Grid>
        <ReceiptLocation branch={branch} plan={plan} required={required} line={line} update={changes => updateLine(i, changes)} />
        {branch && line.product && <PriceHistory key={branch + "/" + line.product} line={line} branch={branch} supplier={supplier} />}
        {line.loose_sale_allowed === "true" && Number(line.units_per_pack) >= 2 && <Text fontSize="sm">
          Receive {(Number(line.qty) + Number(line.free_qty)) * Number(line.units_per_pack)} pieces
          {salePrice !== "" && " · " + money(Math.floor(Math.round(Number(salePrice) * 100) / Number(line.units_per_pack)) / 100) + " per piece"}
        </Text>}
      </Stack>
    </Box>
  );
});

function SupplierReview({ scan, form, field, suppliers, createSupplier }) {
  const creating = form.supplier === "new";
  const selected = suppliers.find(row => String(row.id) === form.supplier);
  const printed = scannedSupplier(scan);
  return (
    <Stack borderWidth="1px" borderRadius="md" spacing={3} p={3}>
      <Text fontWeight="semibold">{creating ? "New supplier" : "Supplier details"}</Text>
      {!selected && <Flex align="center" wrap="wrap" gap={3}>
        <Text fontSize="sm">Select an existing supplier or add the scanned details to Masters.</Text>
        <OutlineButton type="button" sx={formButton} leftIcon={<FaPlus />} onClick={createSupplier}>
          Add to Supplier Masters
        </OutlineButton>
      </Flex>}
      <Grid {...fieldGrid}>
        {supplierDetails.map(([key, label, maxLength, type]) => {
          const wide = key === "address" ? "1 / -1" : undefined;
          if (creating) {
            const Input = key === "address" ? TextArea : TextInput;
            return <Box key={key} gridColumn={wide}>
              <Input {...field(key, true)} label={label} type={type} maxLength={maxLength}
                isRequired={key === "name" || key === "phone"} />
            </Box>;
          }
          const detail = supplierDisplay(key, selected, printed);
          if (!detail) return null;
          return <Box key={key} gridColumn={wide} overflowWrap="anywhere">
            <Text fontSize="xs" fontWeight="bold">{label}</Text>
            <Text fontSize="sm" whiteSpace="pre-line">{detail.value}</Text>
            {detail.conflict && <Text fontSize="sm" fontWeight="medium" color="orange.600" _dark={{ color: "orange.200" }}>
              Invoice: {detail.conflict}
            </Text>}
          </Box>;
        })}
      </Grid>
    </Stack>
  );
}

function Invoice({ plans, required, duplicate, mode, options, form, field, lines, setLines, scan, reviewed, setReviewed, createProduct, createSupplier }) {
  const navigate = useNavigate();
  const [today] = useState(() => localDay(Date.now()));
  const suppliers = options.suppliers.filter(s => s.branches.includes(Number(form.branch)));
  const suggestion = scan && suggestInvoiceRates(lines, form.bill_total);
  const totalDifference = Math.round((Number(form.bill_total) - purchaseTotal(lines)) * 100) / 100;

  const products = useMemo(() => new Map(options.products.map(product => [
    String(product.id),
    { id: product.id, label: [product.name, product.strength].filter(Boolean).join(" · ") },
  ])), [options.products]);
  const branchField = (
    <SelectInput label="Branch" {...field("branch")} isDisabled={Boolean(scan)}>
      <option value="">Choose branch</option>
      {options.branches.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
    </SelectInput>
  );

  if (mode === "automatic" && !scan) {
    return <>
      {branchField}
      <InvoiceScanner key={form.branch} branch={form.branch} onResult={result => navigate("/inventory/stock-in/review/" + result.id)} />
    </>;
  }

  return <>
    <Grid {...fieldGrid}>
      {branchField}
      <SelectInput label="Supplier" {...field("supplier")} isDisabled={!form.branch}>
        <option value="">Choose supplier</option>
        {scan && <option value="new">+ Create supplier in Masters</option>}
        {suppliers.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </SelectInput>
      {scan && <TextInput label="Generated invoice number" value={scan.invoice_number} isReadOnly />}
      <TextInput label={scan ? "Printed supplier reference" : "Supplier invoice number"} maxLength={50}
        {...field("reference_no")} isRequired={!scan} />
      <Method label="Planned payment method" input={field("payment_method")} />
      <TextInput label="Payment due date (default 30 days)" type="date" {...field("due_date")} isRequired={false} />
    </Grid>
    {duplicate && <Alert status="error" role="alert">{duplicate}</Alert>}
    {scan && <>
      <SupplierReview {...{ scan, form, field, suppliers, createSupplier }} />
      <Text fontSize="sm">Leave the printed reference blank to use the generated invoice number.</Text>
      {scan.warning && <Alert status="warning">{scan.warning}</Alert>}
      <Alert status="info">{scan.items.length
        ? "Read " + scan.items.length + " rows. Check for missing rows, incorrect values and product strengths."
        : "No product rows recognized. Try another photo, use AI vision or enter the bill manually."}</Alert>
      {scan.text && <details><summary>View extracted text</summary>
        <Box as="pre" overflow="auto" maxH="240px" fontSize="xs">{scan.text}</Box></details>}
      <Grid {...fieldGrid}>
        <TextInput label="Invoice date" type="date" max={today} {...field("invoice_date")} />
        <TextInput label="Printed bill total (₹)" {...moneyField} {...field("bill_total")} />
      </Grid>
    </>}
    {suggestion && <Alert status="warning" flexWrap="wrap" gap={3}>
      <Text flex="1 1 18rem">
        Check {suggestion.count} incomplete rows against the bill. The other rows show {suggestion.discount}% discount
        and {suggestion.gst}% GST. Filling the blanks would give {money(suggestion.total)}.
      </Text>
      <AccentButton type="button" sx={formButton} onClick={() => {
        setReviewed(false);
        setLines(suggestion.filled);
      }}>Fill missing rates</AccentButton>
    </Alert>}
    {!scan && form.branch && !suppliers.length && <Alert status="warning">No active supplier is assigned to this branch.</Alert>}
    {lines.map((line, index) => (
      <InvoiceLine plan={plans[index]} required={required} key={index} branch={form.branch} supplier={form.supplier} line={line} index={index} canRemove={lines.length > 1}
        {...{ products, setLines, scan, today, setReviewed, createProduct }} />
    ))}
    <Flex align="center" justify="space-between" wrap="wrap" gap={2}>
      <OutlineButton sx={formButton} leftIcon={<FaPlus />} onClick={() => { setReviewed(false); setLines([...lines, { ...blankLine }]); }}>Add item</OutlineButton>
      <Text fontWeight="bold">Invoice total {money(purchaseTotal(lines))}</Text>
    </Flex>
    {scan && <>
      {form.bill_total && totalDifference !== 0 && <Alert status={Math.abs(totalDifference) > 1 ? "error" : "warning"}>
        Difference {money(totalDifference)}. {Math.abs(totalDifference) > 1 ? "Correct the invoice before saving." : "This will be recorded as rounding."}
      </Alert>}
      <Checkbox isChecked={reviewed} onChange={event => setReviewed(event.target.checked)}>
        I checked the supplier, all products, batches, expiries, quantities, prices, loose sales and final total against the bill.
      </Checkbox>
    </>}
    <Text fontSize="sm">Saving receives the stock and creates an unpaid bill in Purchase Payments.</Text>
  </>;
}

export function PurchaseForm({ branchId, report, onSaved, close, reviewId }) {
  const purchase = report.endpoint === ENDPOINTS.PURCHASES;
  const payment = report.endpoint === ENDPOINTS.PAYMENTS;
  const [options, setOptions] = useState(null);
  const [productEditor, setProductEditor] = useState(null);
  const [addingSupplier, setAddingSupplier] = useState(false);
  const [scan, setScan] = useState(null);
  const [reviewed, setReviewed] = useState(false);
  const [mode, setMode] = useState(reviewId ? "automatic" : null);
  const [lines, setLines] = useState([blankLine]);
  const [form, setForm] = useState(payment || purchase ? { payment_method: "CASH" } : { return_condition: "GOOD" });
  const [error, setError] = useState("");
  const [rackData, setRackData] = useState(null);
  useEffect(() => {
    if (!purchase || !form.branch) return;
    const controller = new AbortController();
    receivingOptions(form.branch, controller.signal).then(data => {
      if (!controller.signal.aborted) setRackData(data);
    }).catch(err => {
      if (!controller.signal.aborted) {
        setRackData({ branch: form.branch });
        setError(errorText(err));
      }
    });
    return () => controller.abort();
  }, [purchase, form.branch]);
  const receiving = rackData?.branch === form.branch ? rackData : null;
  const plans = useMemo(() => receiptPlan(receiving, lines), [receiving, lines]);
  const required = receiving?.settings?.require_location_on_receipt;
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function loadEntry() {
      // Read the private scan again so a refresh can restore the original invoice.
      let result;
      if (reviewId) {
        const { data } = await api.get(ENDPOINTS.INVOICE_SCANS + reviewId + "/", { signal, params: { review: 1 } });
        result = data.result;
        if (!result?.items) throw new Error("Invoice unavailable");
      }
      const branch = result ? String(result.branch) : branchId;
      const choices = result?.products ? {
        branches: [{ id: result.branch, name: result.branch_name }],
        products: result.products,
        suppliers: result.suppliers,
      } : await loadOptions(report.endpoint, signal, branch);
      if (signal.aborted) return;
      if (result) {
        const suppliers = result.suppliers || choices.suppliers.filter(row => row.branches.includes(Number(branch)));
        choices.suppliers = suppliers.map(row => ({ ...row, branches: [Number(branch)] }));
        setScan(result);
        setForm({
          branch, payment_method: "CASH",
          supplier: supplierForScan(result, suppliers),
          supplierDraft: scannedSupplier(result),
          reference_no: result.reference_no,
          invoice_date: result.invoice_date,
          bill_total: result.bill_total,
        });
        setLines(result.items.length ? invoiceLines(result.items, choices.products) : [blankLine]);
      } else if (choices.branches?.length === 1) {
        setForm(previous => ({ ...previous, branch: String(choices.branches[0].id) }));
      }
      setOptions(choices);
    }
    loadEntry().catch(err => {
      if (signal.aborted) return;
      setError(reviewId && err.response?.status === 404
        ? "This scan has expired, was discarded or has already been saved. Start a new scan from Stock In."
        : errorText(err));
    });
    return () => controller.abort();
  }, [report, branchId, reviewId]);

  const field = (name, supplierField = false) => ({
    name, isRequired: true, value: (supplierField ? form.supplierDraft[name] : form[name]) ?? "",
    onChange: event => {
      const value = event.target.value;
      setError("");
      if (supplierField) {
        setForm(prev => ({ ...prev, supplierDraft: { ...prev.supplierDraft, [name]: value } }));
        return;
      }
      if (name === "branch") setLines(rows => rows.map(row => ({ ...row, location: undefined })));
      setForm(prev => ({ ...prev, [name]: value, ...(name === "branch" && { supplier: "" }),
        ...(name === "payment" && { amount: "" }), ...(name === "batch" && { qty: "" }) }));
    },
  });
  const bill = options?.bills?.find(row => String(row.id) === form.payment);
  const batch = options?.batches?.find(row => String(row.id) === form.batch);
  const requiresReview = Boolean(reviewId);
  const mismatch = Math.abs(Math.round((Number(form.bill_total) - purchaseTotal(lines)) * 100)) > 100;
  const waitingForInvoice = purchase && mode === "automatic" && !scan;
  const choosingMode = purchase && !mode;
  const [conflict, setConflict] = useState(null);
  const reference = String(form.reference_no ?? "").trim() || scan?.invoice_number;
  const supplier = form.supplier === "new" ? undefined : form.supplier || undefined;
  const checkParams = useMemo(() => {
    if (!purchase || !form.branch || !(scan?.invoice_number || (supplier && reference))) return null;
    return { check_invoice: 1, branch: form.branch, supplier, reference_no: reference, invoice_number: scan?.invoice_number };
  }, [purchase, form.branch, supplier, reference, scan?.invoice_number]);
  const duplicate = conflict?.key === checkParams ? conflict.detail : null;

  useEffect(() => {
    if (!checkParams) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get(ENDPOINTS.PURCHASES, {
          params: checkParams,
          signal: controller.signal,
        });
        if (!controller.signal.aborted && data.code) setConflict({ key: checkParams, detail: data.detail });
      } catch {
        // Saving still checks duplicates if the early lookup is unavailable.
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [checkParams]);

  const blocked = (purchase && form.branch && !receiving) || Boolean(duplicate) || choosingMode || waitingForInvoice || !options || (requiresReview && (!reviewed || mismatch)) || (purchase ? !form.supplier : payment ? !bill : !batch);

  async function submit(event) {
    event.preventDefault();
    if (blocked || saving) return;
    setSaving(true);
    setError("");
    try {
      const endpoint = purchase ? report.endpoint : payment ? ENDPOINTS.PAYMENT_TRANSACTIONS : ENDPOINTS.POST_PURCHASE_RETURN;
      const data = purchase ? purchasePayload(form, lines, reviewId, reviewed) : form;
      if (purchase) data.items.forEach((item, index) => {
        item.location = plans[index]?.selected?.id ?? null;
      });
      await api.post(endpoint, data);
      toast({ status: "success", title: purchase ? "Stock received" : payment ? "Payment recorded" : "Stock returned" });
      onSaved?.();
      close();
    } catch (err) {
      const failure = err.response?.data;
      if (purchase && ["duplicate_reference", "duplicate_file"].includes(failure?.code)) {
        setConflict({ key: checkParams, detail: failure.detail });
        toast({ status: "error", title: "Duplicate invoice", description: failure.detail });
        setSaving(false);
        return;
      }
      const items = failure?.items;
      const messages = Array.isArray(items) && items.some(item => typeof item === "object")
        ? items.flatMap((fields, index) => Object.entries(fields).map(([name, message]) =>
          "Item " + (index + 1) + " · " + name.replaceAll("_", " ") + " — " + message))
        : [];
      setError(messages.join(" ") || errorText(err));
      setSaving(false);
    }
  }

  const createProduct = useCallback(async (line) => {
    try {
      const { data } = await api.get(ENDPOINTS.PURCHASES, { params: { product_options: 1 } });
      // Move focus off the invoice before Chakra hides it behind the editor.
      document.activeElement?.blur();
      setProductEditor({ line, choices: data });
    } catch (err) {
      toast({ status: "error", title: errorText(err) });
    }
  }, [toast]);

  function selectSavedProduct(product) {
    setOptions(previous => ({ ...previous, products: [...previous.products, product] }));
    setLines(previous => previous.map(line =>
      line === productEditor.line ? { ...line, product: String(product.id) } : line
    ));
    setReviewed(false);
    setProductEditor(null);
    toast({ status: "success", title: product.name + " saved to Product Master" });
  }

  const productForm = productEditor && (
    <MasterForm section="products" row={{ name: productEditor.line.name || "" }}
      lookupOptions={productEditor.choices} onClose={() => setProductEditor(null)} onSaved={selectSavedProduct} />
  );

  async function discardInvoice() {
    if (!window.confirm("Discard this invoice and its uploaded pages?")) return;
    setSaving(true);
    try {
      await api.delete(ENDPOINTS.INVOICE_SCANS + reviewId + "/");
      close();
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  }

  if (reviewId) {
    return <Box minW={0}>
      {productForm}
      {addingSupplier && <MasterForm section="suppliers" row={form.supplierDraft}
        invoiceBranch={{ id: scan.branch, name: scan.branch_name, scanId: reviewId }}
        onClose={() => setAddingSupplier(false)}
        onSaved={saved => {
          setOptions(prev => ({ ...prev, suppliers: [...prev.suppliers, saved] }));
          setForm(prev => ({ ...prev, supplier: String(saved.id) }));
          setReviewed(false);
          setError("");
          setAddingSupplier(false);
          toast({ status: "success", title: saved.name + " added to Supplier Masters" });
        }} />}
      <PageHeader title="Review scanned invoice" subtitle="Check each product against the supplier bill before receiving stock.">
        <OutlineButton sx={formButton} onClick={close} isDisabled={saving}>Stock overview</OutlineButton>
      </PageHeader>
      {!options && !error && <Text role="status">Loading invoice…</Text>}
      {options && <Stack sx={responsiveForm} as="form" spacing={5} onSubmit={submit} onChangeCapture={() => setReviewed(false)}>
        <Invoice plans={plans} required={required} duplicate={duplicate} createSupplier={() => setAddingSupplier(true)}
          {...{ mode, options, form, field, lines, setLines, scan, reviewed, setReviewed, createProduct }} />
        <Flex sx={formActions}>
          <Box flex="1 1 14rem" minW={0}>
            <Text fontWeight="bold">{lines.length} items · {money(purchaseTotal(lines))}</Text>
            {form.bill_total && <Text fontSize="sm" color={mismatch ? "orange.500" : undefined}>
              Printed {money(form.bill_total)} · Difference {money(Number(form.bill_total) - purchaseTotal(lines))}
            </Text>}
          </Box>
          <OutlineButton sx={removeButton} type="button" onClick={discardInvoice} isDisabled={saving}>Discard</OutlineButton>
          <AccentButton sx={formButton} type="submit" isLoading={saving} isDisabled={blocked}>Confirm stock in</AccentButton>
        </Flex>
      </Stack>}
      {error && <Alert status="error" role="alert">{error}</Alert>}
    </Box>;
  }

  if (productForm) return productForm;

  const title = {
    manual: "Manual stock in",
    automatic: "Automatic stock in",
  }[mode] || "Stock In";

  return (
    <AppModal isOpen title={purchase ? title : report.action} size={purchase ? "3xl" : "xl"}
      onClose={saving ? () => {} : close} footer={<>
        <OutlineButton sx={formButton} onClick={close} isDisabled={saving}>Cancel</OutlineButton>
        {waitingForInvoice && <OutlineButton sx={formButton} onClick={() => setMode(null)}>Back</OutlineButton>}
        {!choosingMode && !waitingForInvoice &&
          <AccentButton sx={formButton} type="submit" form="purchase-entry" isLoading={saving} isDisabled={blocked}>
            {purchase ? "Confirm stock in" : report.action}
          </AccentButton>}
      </>}>
      <Stack sx={responsiveForm} as="form" id="purchase-entry" onSubmit={submit}
        onChangeCapture={() => setReviewed(false)} spacing={4}>
        {!error && !options && <Text>Loading options…</Text>}
        {options && choosingMode && <EntryChoices onSelect={setMode} />}
        {options && purchase && mode && <Invoice plans={plans} required={required} duplicate={duplicate} {...{
          mode, options, form, field, lines, setLines, reviewed, setReviewed, createProduct,
        }} />}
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
          <SelectInput searchable label="Supplier batch" {...field("batch")}>
            <option value="">Search product, batch, supplier or branch</option>
            {options.batches.map(row => <option key={row.id} value={row.id}>
              {row.product_name} · {row.batch_no} · {row.supplier_name} · {row.branch_name}
              {" · Added "}{row.created_at ? tableDate(localDay(row.created_at)) : "—"} · Expiry {tableDate(row.expiry_date)}
            </option>)}
          </SelectInput>
          {batch && <Text>{batch.available_qty} available · Unit cost {money(batch.purchase_price)}</Text>}
          <TextInput label="Units to return" type="number" min={1} step={1} max={batch?.available_qty} {...field("qty")} />
          <SelectInput label="Condition" {...field("return_condition")}>
            <option value="GOOD">Good</option><option value="DAMAGED">Damaged</option>
          </SelectInput>
          <TextInput label="Reason" maxLength={255} {...field("remarks")} />
          {batch && <Text>Return value {money(Number(batch.purchase_price) * Number(form.qty || 0))}. Saving deducts stock immediately. Bill balances stay unchanged.</Text>}
        </> : <Alert status="info">No supplier batches with available stock. For expired batches, open Expiry & Damage Management → Expired Stock.</Alert>)}
        {error && <Alert status="error">{error}</Alert>}
      </Stack>
    </AppModal>
  );
}

export default function PurchaseAction({ report, onSaved, disabled }) {
  const [open, setOpen] = useState(false);
  useCreateAction(disabled, setOpen);
  const opener = useRef(null);

  function openForm(event) {
    // Chakra hides the background before its portal finishes moving focus.
    opener.current = event.currentTarget;
    opener.current.blur();
    setOpen(true);
  }

  useEffect(() => {
    // Wait for the modal to unmount and for any inventory refresh to finish.
    if (open || disabled || !opener.current) return;
    if (document.activeElement === document.body) opener.current.focus();
    opener.current = null;
  }, [open, disabled]);

  return <>
    <AccentButton isDisabled={disabled} leftIcon={<FaPlus />} onClick={openForm}>{report.action}</AccentButton>
    {open && <PurchaseForm report={report} close={() => setOpen(false)} onSaved={onSaved} />}
  </>;
}
