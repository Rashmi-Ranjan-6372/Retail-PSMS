import { tableDate } from "../../../components/common/table/presentation";
import ExpiryBadge from "../../../components/common/badges/ExpiryBadge";
import ActionMenu from "../../../components/common/table/ActionMenu";
import { RefreshButton } from "../../../components/common/buttons/UtilityButtons";
import { useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  Alert, Badge, Box, Button, Flex, Grid, Icon, MenuItem,
  SimpleGrid, Stack, Text, useToast,
} from "@chakra-ui/react";
import {
  FiBell, FiCalendar, FiCheckSquare, FiClock, FiCreditCard,
  FiShoppingCart, FiTag, FiTrendingDown,
} from "react-icons/fi";
import { colors as theme } from "../../../styles/common/colors";
import api from "../../../api/api";
import {
  AppModal, DataTable, PageHeader, PageNavigation, Pagination, SelectInput, TableLoader, TextInput,
} from "../../../components/common";
import { money } from "../../shared/reports/metrics";

const endpoint = "/inventory/operations/";
const sectionIcons = {
  expiry: FiCalendar, slow: FiTrendingDown, count: FiCheckSquare, history: FiClock,
  prices: FiTag, orders: FiShoppingCart, dues: FiBell, cash: FiCreditCard,
};
const panel = {
  bg: theme.glass, border: "1px solid", borderColor: theme.glassBorderStrong,
  rounded: "2xl", minW: 0, p: { base: 3, md: 4 }, shadow: "sm",
};
const sections = {
  expiry: ["Expiry alerts", "Available batches expiring within 90 days, soonest first.",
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
const labels = { due: "Due date", oldest: "Stock since", sold: "Sold (90 days)", price: "Unit cost",
  days: "Days left", alert: "Expiry window", batch: "Batch no." };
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
  return <ActionMenu label={"Actions for " + (row.number || row.batch)} isDisabled={busy}>
    {row.number ? actions.map(action =>
      <MenuItem key={action} onClick={() => {
        if (window.confirm("Mark " + row.number + " as " + action.toLowerCase() + "?")) save({ action, id: row.id });
      }}>Mark as {action.toLowerCase()}</MenuItem>) :
      <MenuItem onClick={() => onCount(row)}>Record physical count</MenuItem>}
  </ActionMenu>;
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
    secondaryOf: { batch: "product", bill: "supplier" }[key],
    align: ["opening", "expected", "counted", "difference", "price", "available", "sold"].includes(key) ? "right" : undefined,
    Cell: row => {
      const value = row[key];
      if (value == null) return "—";
      if (["date", "due", "expiry", "oldest"].includes(key)) return tableDate(value);
      if (key === "product") return <Text fontWeight="bold">{value}</Text>;
      if (key === "batch") return <Text fontFamily="mono" fontWeight="semibold">{value}</Text>;
      if (key === "days") return <ExpiryBadge days={value} limit={90} />;
      if (["alert", "status"].includes(key)) return (
        <Badge display="inline-flex" alignItems="center" gap={1.5} rounded="full" px={2.5} py={1}
          textTransform="none" colorScheme={colors[value] || "gray"}>
          <Box as="span" boxSize="6px" rounded="full" bg="currentColor" />
          {key === "alert" ? { "30 days": "0–30 days", "60 days": "31–60 days", "90 days": "61–90 days" }[value] ?? value : value}
        </Badge>
      );
      if (["cash", "prices", "orders", "dues"].includes(section) &&
          ["opening", "expected", "counted", "difference", "price", "total", "amount"].includes(key)) return money(value);
      return value;
    },
  }));
  if (["count", "orders"].includes(section)) columns.push({ Header: "Actions", accessor: "actions", sortable: false,
    Cell: row => <RowMenu row={row} busy={busy} save={save} onCount={batch => { setSelected(batch); setCount(""); }} /> });

  return <>
    <PageNavigation fallback="/dashboard" />
    <Stack spacing={4} minW={0} sx={{ containerType: "inline-size" }}>
      <PageHeader mb={0} title="Daily Operations" subtitle="Inventory, supplier bills and cash by branch.">
        <RefreshButton onClick={() => update({})} />
      </PageHeader>
      <Grid role="group" aria-label="Operation" gap={1} sx={{
        ...panel, p: 1.5, gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
        "@container (min-width: 520px)": { gridTemplateColumns: "repeat(4, minmax(0, 1fr))" },
        "@container (min-width: 1040px)": { gridTemplateColumns: "repeat(8, minmax(0, 1fr))" },
      }}>
        {Object.entries(sections).map(([key, [name]]) => {
          const active = section === key;
          return <Button key={key} aria-pressed={active} colorScheme="teal"
            variant={active ? "solid" : "ghost"} rounded="xl" minW={0} h="auto"
            py={2.5} px={1} gap={1.5} flexDirection="column" fontSize="xs" whiteSpace="normal"
            lineHeight="short" onClick={() => update({ section: key, search: "" })}>
            <Icon as={sectionIcons[key]} boxSize={4} aria-hidden />
            {name}
          </Button>;
        })}
      </Grid>
      <Stack sx={panel} spacing={4}>
        <Flex gap={3} align="start">
          <Flex bg={theme.primaryBg} color={theme.textAccent} boxSize={9} rounded="xl"
            align="center" justify="center" flexShrink={0}>
            <Icon as={sectionIcons[section]} boxSize={5} aria-hidden />
          </Flex>
          <Box>
            <Text as="h2" fontWeight="bold" fontSize="md">{sections[section][0]}</Text>
            <Text fontSize="sm" color={theme.textSecondary}>{help}</Text>
          </Box>
        </Flex>
        <Flex gap={3} align="center" wrap="wrap">
          <Box flex="1 1 180px" minW={0}><SelectInput size="sm" label="Branch" value={query.branch || result?.branch || ""}
            onChange={event => update({ branch: event.target.value })}>
            {result?.branches?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </SelectInput></Box>
          <Box flex="2 1 220px" minW={0}><TextInput size="sm" label="Search" type="search"
            value={query.search} onChange={event => update({ search: event.target.value })} /></Box>
          {section === "orders" && <Button colorScheme="teal" isLoading={busy} isDisabled={result?.query !== query || !!result?.error}
            onClick={() => save({ action: "generate" })}>Generate orders</Button>}
        </Flex>
        {section === "orders" && result?.query === query && !result.error &&
          <Box><Button isDisabled={busy} variant="outline"
            onClick={() => save({ action: result.automatic ? "disable" : "enable" })}>
            {result.automatic ? "Disable daily drafts" : "Enable daily drafts"}
          </Button></Box>}
      </Stack>
      <Box sx={panel}>
        {result?.query !== query ? <TableLoader rows={4} /> : result.error ? <Alert status="error">{result.error}</Alert> : <>
          {result.cash && <CashForm cash={result.cash} save={save} busy={busy} />}
          <DataTable responsive paged columns={columns} data={result.data} emptyMessage="No matching records."
            tools={<Flex mr="auto" align="center" gap={2}>
              <Text fontSize="sm" fontWeight="semibold">{section === "expiry" ? "Expiring batches" : "Records"}</Text>
              <Badge colorScheme="teal" rounded="full" px={2}>{result.count}</Badge>
            </Flex>} />
          <Pagination page={result.page} pageSize={result.page_size} count={result.count}
            onChange={(page, page_size) => update({ page, page_size })} />
        </>}
      </Box>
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
    </Stack>
  </>;
}
