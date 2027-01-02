import { tableDate } from "../../../components/common/table/presentation";
import ActionMenu from "../../../components/common/table/ActionMenu";
import { RefreshButton } from "../../../components/common/buttons/UtilityButtons";
import { useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  Alert, Badge, Box, Button, Flex, Grid, Icon, MenuItem,
  SimpleGrid, Stack, Text, useToast,
} from "@chakra-ui/react";
import {
  FiBox, FiTruck, FiBell, FiCalendar, FiCheckSquare, FiClock, FiCreditCard,
  FiShoppingCart, FiTag, FiTrendingDown, FiActivity, FiBriefcase, FiSearch,
} from "react-icons/fi";
import { colors as theme } from "../../../styles/common/colors";
import api from "../../../api/api";
import {
  AppModal, DataTable, PageHeader, PageNavigation, Pagination, SelectInput, TableLoader, TextInput,
} from "../../../components/common";
import { money } from "../../shared/reports/metrics";

const endpoint = "/inventory/operations/";
const sectionIcons = {
  health: FiActivity, payments: FiCreditCard, expiry: FiCalendar, slow: FiTrendingDown, count: FiCheckSquare, history: FiClock,
  prices: FiTag, orders: FiShoppingCart, dues: FiBell, cash: FiBriefcase,
};
const groups = [
  { name: "Stock", icon: FiBox, tasks: ["expiry", "slow", "count", "history"] },
  { name: "Suppliers", icon: FiTruck, tasks: ["orders", "prices", "dues"] },
  { name: "Cash & reports", icon: FiBriefcase, tasks: ["payments", "cash", "health"] },
];

const panel = {
  bg: theme.glass, border: "1px solid", borderColor: theme.glassBorderStrong,
  rounded: "2xl", minW: 0, p: { base: 3, md: 4 }, shadow: "sm",
};
const sections = {
  health: ["Business health", "Month-to-date sales after returns, expenses and estimated net profit. Balances and stock are current.", "branch"],
  payments: ["Payment history", "Find customer collections, supplier payments and reversals by bill number.", "date bill reference entry kind method amount"],
  expiry: ["Expiry alerts", "Available batches expiring within 90 days, soonest first.",
    "product batch expiry days alert available"],
  slow: ["Stock movement", "Compare fast, slow and unsold stock over the last 90 days.",
    "product unit oldest available sold status"],
  count: ["Verify stock", "Count all physical units, including reserved units. Confirming a difference posts a stock adjustment.",
    "product batch expiry unit expected available"],
  history: ["Count history", "Review saved physical counts and adjustments.",
    "date product batch expected counted difference staff"],
  prices: ["Supplier prices", "Latest purchase price from each supplier, lowest first for each product and unit.",
    "product unit supplier price date"],
  orders: ["Purchase orders", "Create drafts from reorder levels. Record the purchase before marking an order received.",
    "number date supplier product unit quantity price total status"],
  dues: ["Bills due", "Check overdue bills and upcoming payments. Bills without a due date use 30 days from purchase.",
    "supplier bill due amount status"],
  cash: ["Day closing", "Check the day's cash transactions before closing. The last counted balance is suggested for the next opening.",
    "date opening expected counted difference status"],
};
const windows = { "30 days": "0–30 days", "60 days": "31–60 days", "90 days": "61–90 days" };
const labels = { due: "Due date", oldest: "Stock since", sold: "Sold (90 days)", price: "Unit cost",
  days: "Days left", alert: "Expiry window", batch: "Batch no." };
const colors = { "Fast moving": "green", "30 days": "red", "60 days": "orange", "90 days": "teal", Overdue: "red",
  "Due today": "orange", "Due soon": "yellow", "Dead stock": "red", "Slow moving": "orange",
  Closed: "green", Ordered: "teal" };

function Health({ result, busy, save }) {
  const { health, schedule, email } = result;
  const metrics = {
    "Net sales": money(health.sales), Expenses: money(health.expenses),
    ...(health.profit !== undefined && { "Estimated profit": health.profit == null ? "Unavailable" : money(health.profit) }),
    "Customer dues": money(health.dues), "Supplier dues": money(health.supplier_dues),
    "Products in stock": health.stocked, "Batches expiring in 90 days": health.expiry,
    Invoices: health.invoices,
  };
  return <Stack spacing={4}>
    <SimpleGrid columns={{ base: 2, lg: 4 }} spacing={3}>
      {Object.entries(metrics).map(([label, value]) => <Box key={label} sx={panel}>
        <Text fontSize="sm" color={theme.textSecondary}>{label}</Text>
        <Text fontSize="xl" fontWeight="bold" overflowWrap="anywhere">{value}</Text>
      </Box>)}
    </SimpleGrid>
    {schedule && <Stack sx={panel}>
      <Text fontWeight="bold">Scheduled reports</Text>
      <Text fontSize="sm">Email the last complete day or month to {email} using retailer SMTP.</Text>
      {["daily", "monthly"].map(frequency => <Flex key={frequency} gap={3} align="center" wrap="wrap">
        <Button size="sm" colorScheme="teal" variant={schedule[frequency] ? "outline" : "solid"}
          isDisabled={busy} onClick={() => save({ action: "schedule", frequency, enabled: !schedule[frequency] })}>
          {schedule[frequency] ? "Disable" : "Enable"} {frequency} report
        </Button>
        <Text fontSize="sm">Last period sent through {schedule["last_" + frequency] || "—"}</Text>
      </Flex>)}
    </Stack>}
  </Stack>;
}

function CashForm({ cash, save, busy }) {
  const [amount, setAmount] = useState(cash.opened ? "" : String(cash.opening));
  const [refunds, setRefunds] = useState(String(cash.refunds));
  const expected = cash.closed ? cash.expected : cash.before_refunds - Number(refunds);
  function submit(event) {
    event.preventDefault();
    if (cash.opened && !window.confirm("Have all counters synced pending bills? Check sales, purchases, expenses and collections. The closing count cannot be edited.")) return;
    save({ action: cash.opened ? "close" : "open", date: cash.date, amount, refunds });
  }
  return <Stack as="form" onSubmit={submit} spacing={4} p={4} borderWidth="1px" borderRadius="xl">
    <Text fontWeight="bold">{cash.date} · {cash.closed ? "Closed" : cash.opened ? "Open" : "Opening balance"}</Text>
    {cash.sales != null && <>
      <Text fontWeight="semibold">All payment methods · before sales returns</Text>
      <SimpleGrid columns={{ base: 2, lg: 4 }} spacing={3}>
        {Object.entries({ Sales: cash.sales, Purchases: cash.purchases, "Expenses paid": cash.all_expenses,
          Collections: cash.collections }).map(([key, amount]) =>
          <Box key={key}><Text fontSize="sm">{key}</Text><Text fontWeight="bold">{money(amount)}</Text></Box>)}
      </SimpleGrid>
      <Flex gap={3} wrap="wrap">{cash.counters.map(row =>
        <Badge key={row.counter} colorScheme="teal">{row.counter} · {money(row.amount)}</Badge>)}</Flex>
      <Text fontWeight="semibold">Cash drawer</Text>
    </>}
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
  const [params, setParams] = useSearchParams();
  const task = params.get("section");
  const section = Object.hasOwn(sections, task) ? task : "expiry";
  return <OperationView key={section} section={section} params={params} setParams={setParams} />;
}

function OperationView({ section, params, setParams }) {
  const group = groups.find(item => item.tasks.includes(section));
  const [query, setQuery] = useState({
    section,
    branch: params.get("branch") || "", window: "", page: 1, page_size: 10, search: "" });
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState(null);
  const [count, setCount] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  function openTask(task) {
    if (task === section || busy) return;
    const next = new URLSearchParams(params);
    next.set("section", task);
    if (query.branch) next.set("branch", query.branch);
    setParams(next);
  }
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
      if (key === "available") return <Text fontWeight="bold" color={theme.textPrimary}>{value}</Text>;
      if (key === "days") return (
        <Badge display="inline-flex" alignItems="center" gap={1.5} rounded="full" px={2.5} py={1}
          textTransform="none" colorScheme={colors[row.alert]}>
          <Icon as={FiClock} />{value === 0 ? "Today" : value === 1 ? "1 day" : value + " days"}
        </Badge>
      );
      if (key === "alert") return <Text color={theme.textSecondary}>{windows[value]}</Text>;
      if (key === "status") return (
        <Badge display="inline-flex" alignItems="center" gap={1.5} rounded="full" px={2.5} py={1}
          textTransform="none" colorScheme={colors[value] || "gray"}>
          <Box as="span" boxSize="6px" rounded="full" bg="currentColor" />
          {value}
        </Badge>
      );
      if (["payments", "cash", "prices", "orders", "dues"].includes(section) &&
          ["opening", "expected", "counted", "difference", "price", "total", "amount"].includes(key)) return money(value);
      return value;
    },
  }));
  if (["count", "orders"].includes(section)) columns.push({ Header: "Actions", accessor: "actions", sortable: false,
    Cell: row => <RowMenu row={row} busy={busy} save={save} onCount={batch => { setSelected(batch); setCount(""); }} /> });

  return <>
    <PageNavigation fallback="/dashboard" />
    <Stack spacing={4} minW={0} sx={{ containerType: "inline-size" }}>
      <PageHeader mb={0} title="Daily Operations" subtitle="Choose a category, then select a task.">
        <RefreshButton onClick={() => update({})} />
      </PageHeader>
      <Stack as="nav" aria-label="Daily operations" spacing={0} sx={{
        ...panel, p: 0,
        "& button": { transition: "background-color 160ms, color 160ms, box-shadow 160ms" },
        "& button:focus-visible": { outline: "2px solid", outlineColor: theme.textAccent, outlineOffset: "-3px" },
      }}>
        <Grid templateColumns="repeat(3, minmax(0, 1fr))" gap={2} p={2} role="group" aria-label="Categories"
          borderBottomWidth="1px" borderColor={theme.glassBorder} bg={theme.glassDark} roundedTop="2xl">
          {groups.map(item => {
            const active = item === group;
            return <Button key={item.name} aria-pressed={active} isDisabled={busy}
              variant="unstyled" display="flex" rounded="xl" minH="52px" h="auto" py={2} px={1}
              gap={2.5} whiteSpace="normal" fontSize="md" fontWeight="bold" lineHeight="short"
              bg={active ? "linear-gradient(115deg, #115e59, #0f766e 65%, #087e78)" : "transparent"}
              color={active ? "white" : theme.textPrimary}
              boxShadow={active ? "inset 0 1px 0 #ffffff35, 0 3px 9px #0f766e30" : "none"}
              _hover={{ bgColor: active ? theme.primaryDark : theme.primaryBg }}
              sx={{
                "&:focus-visible": { outlineColor: active ? "white" : theme.textAccent },
                "@container (max-width: 740px)": { fontSize: "sm", gap: 1.5 },
                "@container (max-width: 530px)": { flexDirection: "column", gap: 1, fontSize: "xs" },
              }}
              onClick={() => !active && openTask(item.tasks[0])}>
              <Flex as="span" boxSize={8} rounded="lg" align="center" justify="center" flexShrink={0}
                bg={active ? "whiteAlpha.200" : theme.primaryBg} color={active ? "white" : theme.textAccent}>
                <Icon as={item.icon} boxSize="18px" aria-hidden />
              </Flex>
              {item.name}
            </Button>;
          })}
        </Grid>
        <Grid role="group" aria-label={group.name + " tasks"} gap={1} px={2} pt={1}
          sx={{ gridTemplateColumns: "repeat(" + group.tasks.length + ", minmax(0, 1fr))",
            "@container (max-width: 640px)": {
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              "& button:last-child:nth-child(odd)": { gridColumn: "1 / -1" },
            } }}>
          {group.tasks.map(task => {
            const active = task === section;
            return <Button key={task} aria-pressed={active} isDisabled={busy} variant="unstyled"
              display="flex" position="relative" gap={2} minW={0} roundedTop="lg" roundedBottom={0}
              fontSize="sm" fontWeight={active ? "bold" : "semibold"} whiteSpace="normal"
              h="auto" minH="44px" py={2} px={1} lineHeight="short"
              bg={active ? "linear-gradient(0deg, " + theme.primaryBg + ", transparent)" : "transparent"}
              color={active ? theme.textAccent : theme.textSecondary}
              _after={active ? { content: '""', position: "absolute", bottom: 0, left: "12%", right: "12%",
                height: "3px", roundedTop: "full", bg: "currentColor" } : undefined}
              _hover={{ bgColor: theme.primaryBg, color: theme.textAccent }}
              sx={{ "@container (max-width: 480px)": { fontSize: "xs", gap: 1 } }}
              onClick={() => openTask(task)}>
              <Icon as={sectionIcons[task]} boxSize={4} flexShrink={0} aria-hidden />{sections[task][0]}
            </Button>;
          })}
        </Grid>
      </Stack>
      <Stack sx={{ ...panel, "& td": { fontVariantNumeric: "tabular-nums" },
        "@container (min-width: 900px)": { "& tbody td": { py: 2 } } }} spacing={4}>
        <Flex wrap="wrap" gap={4} align="center" justify="space-between">
          <Box flex="1 1 280px">
            <Flex align="center" gap={2}>
              <Text as="h2" fontWeight="bold" fontSize="lg">{sections[section][0]}</Text>
              {section !== "health" && result?.query === query && !result.error &&
                <Badge rounded="full" px={2.5} colorScheme="teal">{result.count}</Badge>}
            </Flex>
            <Text fontSize="sm" color={theme.textSecondary}>{help}</Text>
            {["slow", "orders"].includes(section) && <Box as="details" mt={1} fontSize="sm">
              <Box as="summary" cursor="pointer" color={theme.textAccent} fontWeight="semibold">
                {section === "slow" ? "How stock is classified" : "How orders work"}
              </Box>
              <Text mt={1}>{section === "slow"
                ? "Fast products sold at least 30 units. Slow products sold up to 5 units and have stock at least 30 days old. Dead stock is at least 90 days old with no sales."
                : "Products default to reordering at 10 units or fewer and replenishing to 30. All lines on one order change status together. Drafts stay here until you contact the supplier."}</Text>
            </Box>}
          </Box>
          <Flex gap={3} align="center" wrap="wrap" flex={section === "health" ? "0 1 240px" : "1 1 420px"} minW={0}>
            <Box flex="1 1 145px" minW={0}><SelectInput size="sm" label="Branch" value={query.branch || result?.branch || ""}
              isDisabled={busy} onChange={event => {
                const branch = event.target.value;
                setParams({ section, branch }, { replace: true });
                update({ branch, search: "", window: "" });
              }}>
              {result?.branches?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </SelectInput></Box>
            {section !== "health" && <Box flex="2 1 210px" minW={0} position="relative">
              <Icon as={FiSearch} position="absolute" top="50%" transform="translateY(-50%)" left={3}
                color={theme.textSecondary} zIndex={1} pointerEvents="none" aria-hidden />
              <TextInput size="sm" label={section === "expiry" ? "Search product or batch" : "Search"}
                labelOffset="2.25rem" sx={{ pl: 9 }} type="search" value={query.search}
                onChange={event => update({ search: event.target.value })} />
            </Box>}
            {(query.search || query.window) && <Button size="sm" colorScheme="teal" variant="ghost"
              onClick={() => update({ search: "", window: "" })}>Clear filters</Button>}
            {section === "orders" && <Button colorScheme="teal" isLoading={busy} isDisabled={result?.query !== query || !!result?.error}
              onClick={() => save({ action: "generate" })}>Create drafts</Button>}
          </Flex>
        </Flex>
        {section === "orders" && result?.query === query && !result.error &&
          <Box><Button isDisabled={busy} variant="outline"
            onClick={() => save({ action: result.automatic ? "disable" : "enable" })}>
            {result.automatic ? "Disable daily drafts" : "Enable daily drafts"}
          </Button></Box>}
        {result?.query !== query ? <TableLoader rows={4} /> : result.error ? <Alert status="error">{result.error}</Alert> : result.health ? <Health result={result} save={save} busy={busy} /> : <>
          {result.cash && <CashForm cash={result.cash} save={save} busy={busy} />}
          <DataTable responsive paged columns={columns} data={result.data} emptyMessage={query.search || query.window ? "No matches. Try clearing the filters." : "No records for this branch."}
            tools={section === "expiry" && <Flex mr="auto" wrap="wrap" align="center" gap={2} role="group" aria-label="Expiry window">
              {["", ...Object.keys(windows)].map(value => {
                const active = query.window === value;
                return <Button key={value} size="sm" rounded="full" fontWeight="semibold" fontSize="xs"
                  variant={active ? "solid" : "outline"} colorScheme={colors[value] || "teal"}
                  aria-pressed={active} onClick={() => update({ window: value })}>
                  {windows[value] || "All batches"}
                </Button>;
              })}
            </Flex>} />
          <Pagination page={result.page} pageSize={result.page_size} count={result.count}
            onChange={(page, page_size) => update({ page, page_size })} />
        </>}
      </Stack>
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
