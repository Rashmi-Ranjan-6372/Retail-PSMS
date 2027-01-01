import { RefreshButton } from "../../../components/common/buttons/UtilityButtons";
import { createContext, useContext, useEffect, useState } from "react";
import { Alert, Box, Button, Checkbox, Flex, Icon, Stack, Text, useToast } from "@chakra-ui/react";
import { FiAlertCircle, FiAlertTriangle, FiBell, FiChevronDown, FiChevronUp, FiClock, FiShoppingCart } from "react-icons/fi";
import { Link } from "react-router-dom";
import api from "../../../api/api";
import { AppModal, SelectInput, PrimaryButton, StatusBadge, TextInput } from "../../../components/common";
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
  if (!item || String(context.branch) !== String(row.branch)) {
    return <StatusBadge status={!row.available_qty ? "danger" : row.status === "Low stock" ? "warning" : "success"} textTransform="none">{row.status}</StatusBadge>;
  }

  return (
    <Flex align="center" justify="space-between" wrap="wrap" gap={2} minW={{ base: "auto", xl: "215px" }}>
      <StatusBadge status={item.available ? "warning" : "danger"} textTransform="none">
        {item.available ? "Low stock" : "Out of stock"}
      </StatusBadge>
      {item.pending ? (
        <Text fontSize="xs" fontWeight="semibold">PO-{item.pending} ({item.status})</Text>
      ) : (
        <PrimaryButton
          sx={{ width: "auto", h: 8, px: 3, fontSize: "xs", boxShadow: "sm" }}
          leftIcon={<FiShoppingCart size={15} />}
          isDisabled={disabled}
          onClick={() => context.open([item])}
        >
          Reorder
        </PrimaryButton>
      )}
    </Flex>
  );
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
          {item.transfer_qty > 0 && <Alert status="info">
            Before buying, check a transfer of up to {item.transfer_qty} from {item.transfer_from}.
          </Alert>}
          {item.selected && <>
            <Text fontSize="sm">Suggested quantity {item.suggested}
              {item.last_supplier && " · Last supplier " + data.suppliers[item.last_supplier]}
              {quote && " · " + quote.size + " units per pack"}
            </Text>
            <SelectInput size="sm" aria-label={"Supplier for " + item.product} value={item.supplier_id ?? ""}
              onChange={e => {
                const id = Number(e.target.value);
                update(item, { supplier_id: id, price: item.prices[id]?.price ?? "" });
              }}>
              <option value="">Select supplier</option>
              {Object.entries(data.suppliers).map(([id, name]) =>
                <option key={id} value={id}>{name}{Number(id) === item.preferred ? " (preferred)" : ""}</option>)}
            </SelectInput>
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

function AlertMetric({ icon, label, count, tone, ...props }) {
  return <Button variant="ghost" colorScheme={tone} flex="1 1 auto" h="auto"
    px={3} py={2.5} rounded="lg" gap={2} bg={tone + ".50"}
    color={tone + ".800"} _dark={{ bg: tone + ".900", color: tone + ".100" }}
    _hover={{ boxShadow: "inset 0 0 0 1px currentColor" }}
    _disabled={{ cursor: "default", boxShadow: "none" }} {...props}>
    <Icon as={icon} boxSize={4} />
    <Text as="span" fontSize="sm" fontWeight="medium">{label}</Text>
    <Text as="span" ml="auto" pl={2} fontSize="lg" fontWeight="bold">{count}</Text>
  </Button>;
}

export default function QuickReorder({ branch, children, refresh, collapseWhenEmpty = false }) {
  const { role } = useAuth();
  const enabled = [ROLES.ADMIN, ROLES.SUPER_ADMIN].includes(role);
  const [choice, setChoice] = useState("");
  const [version, setVersion] = useState(0);
  const [data, setData] = useState(null);
  const [expandedData, setExpandedData] = useState(null);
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
  const canCollapse = collapseWhenEmpty && !rows.length && data?.pending === 0;
  const collapsed = canCollapse && expandedData !== data;
  function reload() {
    setData(null);
    setError("");
    setVersion(value => value + 1);
  }
  return <StockContext.Provider value={{ items: new Map(rows.map(row => [keyOf(row), row])), branch: data?.branch, open }}>
    {error && <Alert status="warning">Reorder alerts unavailable. {error}<Button size="xs" onClick={reload}>Retry</Button></Alert>}
    {data && <Flex as="section" aria-label="Stock alerts" align="center" wrap="wrap"
      gap={4} borderWidth="1px" rounded="card" px={4} py={collapsed ? 2 : 4} mb={4} bg="white"
      _dark={{ bg: "whiteAlpha.50" }} shadow="sm">
      <Flex align="center" gap={3} wrap="wrap" maxW="100%">
        <Flex align="center" gap={2}>
          <Icon as={FiBell} boxSize={5} color="teal.600" _dark={{ color: "teal.200" }} />
          <Text fontWeight="bold">Stock alerts</Text>
        </Flex>
        <Box maxW="100%">
          <SelectInput aria-label="Reorder branch" size="sm" rounded="lg" value={data.branch}
            maxW="12rem" isDisabled={!!branch || data.branches.length === 1}
            _disabled={{ opacity: 0.8, cursor: "default" }}
            onChange={e => { setData(null); setChoice(e.target.value); }}>
            {data.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </SelectInput>
        </Box>
      </Flex>
      {canCollapse && (
        <Button size="sm" variant="ghost" colorScheme="teal" aria-expanded={!collapsed}
          rightIcon={collapsed ? <FiChevronDown /> : <FiChevronUp />}
          onClick={() => setExpandedData(collapsed ? data : null)}>
          {collapsed ? "No stock alerts" : "Hide details"}
        </Button>
      )}
      <Flex display={collapsed ? "none" : "flex"} flex="1 1 34rem" wrap="wrap" gap={2} minW={0}>
        <AlertMetric icon={FiAlertCircle} tone="red" label="Out of stock" count={out.length}
          isDisabled={!out.some(r => !r.pending)} onClick={() => open(out)} />
        <AlertMetric icon={FiAlertTriangle} tone="orange" label="Low stock" count={rows.length - out.length}
          isDisabled={!ready.some(r => r.available)} onClick={() => open(ready.filter(r => r.available))} />
        <AlertMetric icon={FiClock} tone="teal" label="Pending orders" count={data.pending}
          as={Link} to={"/inventory/operations?section=orders&branch=" + data.branch} />
      </Flex>
      <Flex gap={2} ml="auto" wrap="wrap" w={{ base: "full", md: "auto" }}>
        <Button display={collapsed ? "none" : "inline-flex"} size="sm" h={10} rounded="lg" flexGrow={1} colorScheme="teal" leftIcon={<FiShoppingCart />}
          isDisabled={!ready.length} onClick={() => open(ready)}>Reorder all</Button>
        <RefreshButton flexGrow={1}
          onClick={reload}>Refresh alerts</RefreshButton>
      </Flex>
    </Flex>}
    {children}
    {data && selection && <Review data={data} initial={selection} close={() => open(null)}
      saved={message => { toast({ title: message, status: "success" }); open(null); reload(); }} />}
  </StockContext.Provider>;
}
