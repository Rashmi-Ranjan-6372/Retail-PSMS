import { useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  Alert, Badge, Box, Button, Flex, IconButton, Menu, MenuButton, MenuItem, MenuList,
  Portal, SimpleGrid, Stack, Text, useToast,
} from "@chakra-ui/react";
import { FaEllipsisV } from "react-icons/fa";
import api from "../../../api/api";
import {
  AppModal, DataTable, PageHeader, PageNavigation, Pagination, SelectInput, TableLoader, TextInput,
} from "../../../components/common";
import { money } from "../../shared/reports/metrics";

const endpoint = "/inventory/operations/";
const sections = {
  expiry: ["Expiry alerts", "Available batches grouped by the next 30, 60 or 90 days.",
    "product batch expiry days alert available"],
  slow: ["Slow & dead stock", "Slow means at most 5 units sold in 90 days with stock aged 30+ days. Dead means no sales and stock aged 90+ days.",
    "product unit oldest available sold status"],
  count: ["Verify stock", "Count all physical units, including reserved units. Confirming a difference posts a stock adjustment.",
    "product batch expiry unit expected available"],
  history: ["Count history", "Review saved physical counts and adjustments.",
    "date product batch expected counted difference staff"],
  prices: ["Supplier prices", "Latest purchase price from each supplier, lowest first for each product and unit.",
    "product unit supplier price date"],
  orders: ["Purchase orders", "Generate drafts using product settings (default: 10 or fewer, replenish to 30). Lines with the same PO number change status together. Record purchases separately before marking orders received. Nothing is sent to suppliers.",
    "number date supplier product unit quantity price total status"],
  dues: ["Payment reminders", "Unpaid bills due within 7 days are flagged. Bills without a due date use 30 days from purchase.",
    "supplier bill due amount status"],
  cash: ["Daily cash", "Check the day's cash transactions before closing. The last counted balance is suggested for the next opening.",
    "date opening expected counted difference status"],
};
const labels = { due: "Due date", oldest: "Stock since", sold: "Sold (90 days)", price: "Unit cost" };
const colors = { "30 days": "red", "60 days": "orange", "90 days": "teal", Overdue: "red",
  "Due today": "orange", "Due soon": "yellow", "Dead stock": "red", "Slow moving": "orange",
  Closed: "green", Ordered: "teal" };

function CashForm({ cash, save, busy }) {
  const [amount, setAmount] = useState(cash.opened ? "" : String(cash.opening));
  const [refunds, setRefunds] = useState(String(cash.refunds));
  const expected = cash.closed ? cash.expected : cash.before_refunds - Number(refunds);
  function submit(event) {
    event.preventDefault();
    if (cash.opened && !window.confirm("Close this cash day? The saved count cannot be edited.")) return;
    save({ action: cash.opened ? "close" : "open", date: cash.date, amount, refunds });
  }
  return <Stack as="form" onSubmit={submit} spacing={4} p={4} borderWidth="1px" borderRadius="xl">
    <Text fontWeight="bold">{cash.date} · {cash.closed ? "Closed" : cash.opened ? "Open" : "Opening balance"}</Text>
    {cash.opened && <SimpleGrid columns={{ base: 2, lg: 5 }} spacing={3}>
      {Object.entries({ Opening: cash.opening, "Cash received": cash.income, Expenses: cash.expenses,
        Suppliers: cash.suppliers, "Expected cash": expected }).map(([label, value]) =>
        <Box key={label}><Text fontSize="sm">{label}</Text><Text fontWeight="bold">{money(value)}</Text></Box>)}
    </SimpleGrid>}
    {cash.closed ? <Text>Cash refunds {money(cash.refunds)} · Counted {money(cash.counted)} · Difference {money(cash.counted - expected)}</Text> :
      <Flex wrap="wrap" align="end" gap={3}>
        {cash.opened && <Box><TextInput label="Cash refunds (₹)" type="number" min={0} max={cash.refund_total}
          value={refunds} onChange={e => setRefunds(e.target.value)} step="0.01" isRequired /></Box>}
        <Box><TextInput label={cash.opened ? "Counted cash (₹)" : "Opening cash (₹)"} type="number" min={0}
          value={amount} onChange={e => setAmount(e.target.value)} step="0.01" isRequired /></Box>
        <Button type="submit" colorScheme="teal" isLoading={busy}>{cash.opened ? "Close day" : "Open day"}</Button>
      </Flex>}
    {cash.opened && !cash.closed && <Text fontSize="sm">Recorded refunds {money(cash.refund_total)}. Enter only the cash portion.
      {amount && " Difference " + money(Number(amount) - expected)}</Text>}
  </Stack>;
}

function RowMenu({ row, onCount, save, busy }) {
  if (row.status && !["Draft", "Ordered"].includes(row.status)) return "—";
  const actions = row.status === "Ordered" ? ["Received"] : ["Ordered", "Cancelled"];
  return <Menu placement="bottom-end">
    <MenuButton as={IconButton} icon={<FaEllipsisV />} aria-label={"Actions for " + (row.number || row.batch)}
      variant="ghost" isDisabled={busy} />
    <Portal><MenuList>
      {row.number ? actions.map(action =>
        <MenuItem key={action} onClick={() => {
          if (window.confirm("Mark " + row.number + " as " + action.toLowerCase() + "?")) save({ action, id: row.id });
        }}>Mark as {action.toLowerCase()}</MenuItem>) :
        <MenuItem onClick={() => onCount(row)}>Record physical count</MenuItem>}
    </MenuList></Portal>
  </Menu>;
}

function message(error) {
  const data = error.response?.data;
  return (Array.isArray(data) ? data[0] : data?.detail || Object.values(data || {})[0]?.[0]) || "Could not complete the request.";
}

export default function Operations() {
  const [params] = useSearchParams();
  const [query, setQuery] = useState({
    section: params.get("section") === "orders" ? "orders" : "expiry",
    branch: params.get("branch") || "", page: 1, page_size: 10, search: "" });
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState(null);
  const [count, setCount] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const section = query.section;
  const [, help, keys] = sections[section];
  function update(values) {
    setQuery(previous => ({ ...previous, page: 1, ...values }));
  }
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api.get(endpoint, { params: query, signal: controller.signal }).then(({ data }) => {
        if (!controller.signal.aborted) setResult({ ...data, query });
      }).catch(error => {
        if (!controller.signal.aborted) setResult({ error: message(error), query });
      });
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);

  async function save(payload) {
    if (busy) return;
    setBusy(true);
    try {
      const { data } = await api.post(endpoint, { ...payload, branch: result.branch });
      toast({ status: "success", title: data.message });
      setSelected(null);
      setQuery(previous => ({ ...previous }));
    } catch (error) {
      toast({ status: "error", title: message(error) });
    } finally {
      setBusy(false);
    }
  }

  const columns = keys.split(" ").map(key => ({
    Header: labels[key] || key[0].toUpperCase() + key.slice(1), accessor: key, sortable: false,
    Cell: row => {
      const value = row[key];
      if (value == null) return "—";
      if (["alert", "status"].includes(key)) return <Badge colorScheme={colors[value] || "gray"}>{value}</Badge>;
      if (["cash", "prices", "orders", "dues"].includes(section) &&
          ["opening", "expected", "counted", "difference", "price", "total", "amount"].includes(key)) return money(value);
      return value;
    },
  }));
  if (["count", "orders"].includes(section)) columns.push({ Header: "Actions", accessor: "actions", sortable: false,
    Cell: row => <RowMenu row={row} busy={busy} save={save} onCount={batch => { setSelected(batch); setCount(""); }} /> });

  return <Stack spacing={4} minW={0}>
    <PageNavigation fallback="/dashboard" />
    <PageHeader title="Daily Operations" subtitle="Inventory, supplier bills and cash by branch." />
    <Flex gap={2} wrap="wrap">
      {Object.entries(sections).map(([key, [name]]) =>
        <Button key={key} size="sm" colorScheme="teal" variant={section === key ? "solid" : "outline"}
          onClick={() => update({ section: key, search: "" })}>{name}</Button>)}
    </Flex>
    <Text fontSize="sm">{help}</Text>
    <Flex gap={3} align="center" wrap="wrap">
      <Box minW="200px"><SelectInput label="Branch" value={query.branch || result?.branch || ""}
        onChange={event => update({ branch: event.target.value })}>
        {result?.branches?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
      </SelectInput></Box>
      <Box><TextInput label="Search" value={query.search} onChange={event => update({ search: event.target.value })} /></Box>
      <Button variant="outline" onClick={() => update({})}>Refresh</Button>
      {section === "orders" && <Button colorScheme="teal" isLoading={busy} isDisabled={result?.query !== query || !!result?.error}
        onClick={() => save({ action: "generate" })}>Generate orders</Button>}
    </Flex>
    {section === "orders" && result?.query === query && !result.error &&
      <Box><Button isDisabled={busy} variant="outline"
        onClick={() => save({ action: result.automatic ? "disable" : "enable" })}>
        {result.automatic ? "Disable daily drafts" : "Enable daily drafts"}
      </Button></Box>}
    {result?.query !== query ? <TableLoader rows={4} /> : result.error ? <Alert status="error">{result.error}</Alert> : <>
      {result.cash && <CashForm cash={result.cash} save={save} busy={busy} />}
      <DataTable paged columns={columns} data={result.data} emptyMessage="No matching records." />
      <Pagination page={result.page} pageSize={result.page_size} count={result.count}
        onChange={(page, page_size) => update({ page, page_size })} />
    </>}
    {selected && <AppModal isOpen onClose={() => setSelected(null)} title="Physical stock verification">
      <Stack spacing={4}>
        <Text>{selected.product} · {selected.batch} · Expected {selected.expected}</Text>
        <TextInput label="Physical count" type="number" min="0" step="1" value={count} onChange={e => setCount(e.target.value)} />
        <Text>Difference {count === "" ? "—" : Number(count) - selected.expected}</Text>
        <Button isLoading={busy} isDisabled={count === "" || !Number.isInteger(Number(count)) || Number(count) < 0}
          onClick={() => save({ action: "count", id: selected.id, expected: selected.expected,
            available: selected.available, counted: count })}>Confirm count and adjust stock</Button>
      </Stack>
    </AppModal>}
  </Stack>;
}
