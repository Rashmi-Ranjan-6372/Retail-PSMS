import { createContext, useContext, useEffect, useState } from "react";
import { Alert, Box, Button, Checkbox, Flex, Select, Stack, Text, useToast } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import api from "../../../api/api";
import { AppModal, TextInput } from "../../../components/common";
import { money } from "../../shared/reports/metrics";
import { errorText } from "../../shared/records/errorText";
import useAuth from "../../../hooks/useAuth";
import { ROLES } from "../../../config/roles";

const endpoint = "/inventory/operations/";
const StockContext = createContext(null);
const keyOf = row => row.product_id + "/" + row.unit;

export function Availability({ row, disabled }) {
  const context = useContext(StockContext);
  const item = context?.items.get(row.product + "/" + row.stock_unit);
  if (!item || String(context.branch) !== String(row.branch)) return row.status;
  return <Stack spacing={1}>
    <Text fontSize="sm" color={item.available ? "orange.500" : "red.500"}>
      {item.available ? "Low stock" : "Out of stock"}
    </Text>
    {item.pending ? <Text>PO-{item.pending} ({item.status})</Text> :
      <Button size="xs" colorScheme="teal" isDisabled={disabled} onClick={() => context.open([item])}>Reorder</Button>}
  </Stack>;
}

function Review({ data, initial, close, saved }) {
  const [items, setItems] = useState(() => {
    const chosen = new Set(initial);
    return data.data.filter(row => !row.pending).map(row => ({
      ...row, selected: chosen.has(row), suggested: row.quantity,
      price: row.prices[row.supplier_id]?.price ?? "",
    })).sort((a, b) => Number(b.selected) - Number(a.selected));
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const selected = items.filter(item => item.selected);
  const total = selected.reduce((sum, item) => sum + item.quantity * item.price, 0);
  const groups = new Set(selected.map(item => item.supplier_id).filter(Boolean)).size;
  const invalid = !selected.length || selected.some(item => !item.supplier_id ||
    !Number.isInteger(Number(item.quantity)) || item.quantity < 1 || item.quantity > 10000000 ||
    !(item.price > 0) || !/^\d{1,10}(\.\d{1,2})?$/.test(String(item.price)));
  function update(item, fields) {
    setItems(previous => previous.map(row => row === item ? { ...row, ...fields } : row));
  }
  async function save(status) {
    if (busy || invalid) return;
    setBusy(true);
    try {
      const response = await api.post(endpoint, {
        action: "reorder", status, branch: data.branch,
        items: selected.map(({ product_id, loose, supplier_id, quantity, price, available }) =>
          ({ product_id, loose, supplier_id, quantity, price, available })),
      });
      saved(response.data.message);
    } catch (err) {
      setError(Array.isArray(err.response?.data) ? String(err.response.data[0]) : errorText(err));
      setBusy(false);
    }
  }
  const branch = data.branches.find(b => b.id === data.branch);
  return <AppModal isOpen size="2xl" title={"Quick reorder · " + branch.name}
    onClose={busy ? () => {} : close}
    footer={<Flex gap={2} wrap="wrap" align="center">
      <Text fontWeight="bold">{groups} {groups === 1 ? "order" : "orders"} · Est. {money(total || 0)}</Text>
      <Button size="sm" onClick={close} isDisabled={busy}>Cancel</Button>
      <Button size="sm" onClick={() => save("Draft")} isDisabled={invalid || busy}>Save draft</Button>
      <Button size="sm" colorScheme="teal" onClick={() => save("Ordered")} isDisabled={invalid} isLoading={busy}>
        Create purchase order
      </Button>
    </Flex>}>
    <Stack spacing={3}>
      <Text fontSize="sm">One order per supplier. Nothing is sent automatically. Record the purchase when goods arrive.</Text>
      <Flex gap={2} wrap="wrap">
        <Button size="xs" onClick={() => setItems(items.map(item => ({ ...item, selected: true })))}>Select all</Button>
        <Button size="xs" onClick={() => setItems(items.map(item => ({ ...item, selected: false })))}>Clear selection</Button>
        <Text fontSize="sm">{selected.length} of {items.length} selected</Text>
      </Flex>
      {items.length > 4 && <TextInput label="Find product" value={search} onChange={e => setSearch(e.target.value)} />}
      {!Object.keys(data.suppliers).length && <Alert status="warning">Assign an active supplier to this branch first.</Alert>}
      {items.filter(item => item.product.toLowerCase().includes(search.trim().toLowerCase()))
        .map(item => {
        const quote = item.prices[item.supplier_id];
        return <Stack key={keyOf(item)} p={3} borderWidth="1px" rounded="lg" spacing={2}>
          <Checkbox colorScheme="teal" isChecked={item.selected}
            onChange={e => update(item, { selected: e.target.checked })}>
            <strong>{item.product}</strong> · {item.available} available ({item.unit})
          </Checkbox>
          {item.selected && <>
            <Text fontSize="sm">Suggested quantity {item.suggested}
              {item.last_supplier && " · Last supplier " + data.suppliers[item.last_supplier]}
              {quote && " · " + quote.size + " units per pack"}
            </Text>
            <Select size="sm" aria-label={"Supplier for " + item.product} value={item.supplier_id ?? ""}
              onChange={e => {
                const id = Number(e.target.value);
                update(item, { supplier_id: id, price: item.prices[id]?.price ?? "" });
              }}>
              <option value="">Select supplier</option>
              {Object.entries(data.suppliers).map(([id, name]) =>
                <option key={id} value={id}>{name}{Number(id) === item.preferred ? " (preferred)" : ""}</option>)}
            </Select>
            <Flex gap={3} align="end" wrap="wrap">
              <Box flex="1" minW="120px"><TextInput label={"Quantity (" + item.unit + ")"} type="number"
                min={1} step={1} value={item.quantity} onChange={e => update(item, { quantity: e.target.value })} /></Box>
              <Box flex="1" minW="120px">{quote ?
                <Text fontSize="sm">Last cost per {item.unit.toLowerCase()} {money(quote.price)}</Text> :
                <TextInput label={"Estimated ₹ per " + item.unit.toLowerCase()} type="number" min="0.01" step="0.01"
                  value={item.price} onChange={e => update(item, { price: e.target.value })} />}</Box>
              <Text fontWeight="bold">{money(item.price * item.quantity || 0)}</Text>
            </Flex>
          </>}
        </Stack>;
      })}
      {error && <Alert status="error">{error}</Alert>}
    </Stack>
  </AppModal>;
}

export default function QuickReorder({ branch, children, refresh }) {
  const { role } = useAuth();
  const enabled = [ROLES.ADMIN, ROLES.SUPER_ADMIN].includes(role);
  const [choice, setChoice] = useState("");
  const [version, setVersion] = useState(0);
  const [data, setData] = useState(null);
  const [selection, open] = useState(null);
  const [error, setError] = useState("");
  const toast = useToast();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    api.get(endpoint, { params: { section: "reorder", branch: branch || choice }, signal: controller.signal })
      .then(response => { if (!controller.signal.aborted) { setData(response.data); setError(""); } })
      .catch(err => { if (!controller.signal.aborted) { setData(null); setError(errorText(err)); } });
    return () => controller.abort();
  }, [enabled, branch, choice, version, refresh]);
  if (!enabled) return children || null;
  const rows = data?.data || [];
  const out = rows.filter(row => !row.available);
  const ready = rows.filter(row => !row.pending);
  function reload() {
    setData(null);
    setError("");
    setVersion(value => value + 1);
  }
  return <StockContext.Provider value={{ items: new Map(rows.map(row => [keyOf(row), row])), branch: data?.branch, open }}>
    {error && <Alert status="warning">Reorder alerts unavailable. {error}<Button size="xs" onClick={reload}>Retry</Button></Alert>}
    {data && <Flex align="center" gap={3} wrap="wrap" borderWidth="1px" rounded="lg" p={3} mb={3} fontSize="sm">
      <Text fontWeight="bold">Stock alerts</Text>
      <Select aria-label="Reorder branch" w="auto" maxW="100%" size="sm" value={data.branch}
        isDisabled={!!branch || data.branches.length === 1} onChange={e => { setData(null); setChoice(e.target.value); }}>
        {data.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
      </Select>
      <Button size="sm" variant="ghost" colorScheme="red" isDisabled={!out.some(r => !r.pending)}
        onClick={() => open(out)}>Out of stock {out.length}</Button>
      <Button size="sm" variant="ghost" colorScheme="orange" isDisabled={!ready.some(r => r.available)}
        onClick={() => open(ready.filter(r => r.available))}>Low stock {rows.length - out.length}</Button>
      <Button size="sm" variant="link" as={Link} to={"/inventory/operations?section=orders&branch=" + data.branch}>
        Pending orders {data.pending}
      </Button>
      <Button size="sm" colorScheme="teal" isDisabled={!ready.length} onClick={() => open(ready)}>Reorder all</Button>
      <Button size="xs" variant="outline" onClick={reload}>Refresh alerts</Button>
    </Flex>}
    {children}
    {data && selection && <Review data={data} initial={selection} close={() => open(null)}
      saved={message => { toast({ title: message, status: "success" }); open(null); reload(); }} />}
  </StockContext.Provider>;
}
