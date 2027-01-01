import "./rackLayout.css";
import ActionMenu from "../../../components/common/table/ActionMenu";
import navbar from "../../../styles/components/layout/navbar";
import { conditions, directQuantities, holds } from "./storage";
import RackLabel from "./RackLabel";
import RackDashboard from "./RackDashboard";
import { useEffect, useState } from "react";
import { Alert, Badge, Box, Button, Flex, Icon, MenuItem, SimpleGrid, Spinner, Stack, Text, useToast } from "@chakra-ui/react";
import { FiBox, FiClock, FiEdit2, FiPower, FiTrash2, FiPrinter, FiTool, FiGrid, FiLayers, FiMapPin, FiPackage, FiPlus, FiSettings, FiShuffle } from "react-icons/fi";
import { DataTable, PageHeader, PageNavigation, RefreshButton, SearchFilter, SelectInput, SummaryCards } from "../../../components/common";
import { ROLES } from "../../../config/roles";
import useAuth from "../../../hooks/useAuth";
import { colors } from "../../../styles/common/colors";
import { errorText } from "../../shared/records/errorText";
import { list } from "../masters/masterApi";
import { loadRacks } from "./rackApi";
import RackDialog from "./RackDialog";

const tabs = {
  dashboard: ["Dashboard", FiGrid],
  locations: ["Locations", FiLayers, "No locations yet. Start with a rack."],
  preferences: ["Product preferences", FiMapPin, "No preferred locations yet."],
  batches: ["Batch stock", FiPackage, "No stock batches for this branch."],
  checks: ["Verification", FiGrid, "No physical counts recorded."],
  movements: ["Movement history", FiClock, "No rack movements recorded."],
};
const timestamp = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });
const column = (accessor, Header, props) => ({ accessor, Header, ...props });
const product = [column("product_name", "Product"), column("batch_no", "Batch", { secondaryOf: "product_name" })];
const actions = Cell => column("actions", "Actions", { align: "right", sortable: false, Cell });

function rackColumns(tab, open, writable, data) {
  const used = directQuantities(data.allocations);
  const counts = new Map();
  for (const item of data.allocations) counts.set(item.location, (counts.get(item.location) ?? 0) + 1);
  const locationName = code => code || "Unassigned";
  const tables = {
    locations: [
      column("full_code", "Location"), column("name", "Name", { secondaryOf: "full_code", Cell: row => row.name || null }),
      column("kind_label", "Type"),
      column("storage", "Storage", { Cell: row => <Stack spacing={1} align="start">
        <Text>{conditions[row.storage]}</Text>
        {row.receiving_blocked && <Badge colorScheme="orange">Maintenance</Badge>}
        {row.quarantine && <Badge colorScheme="red">Hold · {holds[row.quarantine]}</Badge>}
      </Stack> }),
      column("capacity", "Direct stock", { Cell: row => {
        const qty = used.get(row.id) || 0;
        return <Stack spacing={1} align="start">
          <Text>{row.capacity || row.refill_at != null ? qty + " / " + (row.capacity || "∞") + " " + row.capacity_unit : "Unlimited"}</Text>
          {row.refill_at != null && qty <= row.refill_at && <Badge colorScheme="orange">Refill</Badge>}
        </Stack>;
      } }),
      column("count", "Direct batches", { align: "right", sortValue: row => counts.get(row.id) ?? 0,
        Cell: row => counts.get(row.id) ?? 0 }),
      column("is_active", "Status", { Cell: row => <Badge colorScheme={row.is_active ? "green" : "gray"}>
        {row.is_active ? "Active" : "Inactive"}</Badge> }),
      actions(row => <ActionMenu label={`Actions for ${row.full_code}`}>
        <MenuItem sx={navbar.menuItem} icon={<FiEdit2 />} onClick={() => open("location", row)}>Edit</MenuItem>
        <MenuItem sx={navbar.menuItem} icon={<FiPrinter />} isDisabled={!row.is_active}
          onClick={() => open("label", row)}>Print QR label</MenuItem>
        {row.kind === "rack" && <MenuItem sx={navbar.menuItem} icon={<FiTool />} onClick={() => open("maintenance", row)}>
          {row.maintenance ? "End maintenance" : "Start maintenance"}
        </MenuItem>}
        <MenuItem sx={navbar.menuItem} icon={<FiPower />} onClick={() => open("toggle", row)}>
          {row.is_active ? "Deactivate" : "Activate"}
        </MenuItem>
      </ActionMenu>),
    ],
    preferences: [
      column("product_name", "Product"), column("location_code", "Preferred location"),
      actions(row => <ActionMenu label={`Actions for ${row.product_name} at ${row.location_code}`}>
        <MenuItem sx={navbar.menuItem} icon={<FiEdit2 />} onClick={() => open("preference", row)}>Edit</MenuItem>
        <MenuItem sx={navbar.menuItem} icon={<FiTrash2 />} color={colors.textDanger}
          onClick={() => open("remove", row)}>Remove</MenuItem>
      </ActionMenu>),
    ],
    batches: [
      ...product, column("expiry_date", "Expiry"), column("quantity", "Physical stock", {
        Cell: row => row.quantity + " " + row.unit,
      }),
      column("locations", "Locations", { Cell: row => row.placements.length ?
        <Flex wrap="wrap" gap={1}>{row.placements.map(item =>
          <Badge colorScheme="teal" key={item.id}>{item.location_code} · {item.quantity}</Badge>)}</Flex> : "—" }),
      column("remaining", "Unassigned", { align: "right", Cell: row => <Text fontWeight="semibold"
        color={row.remaining < 0 ? colors.textDanger : row.remaining ? colors.textWarningDark : colors.textSecondary}>
        {row.remaining < 0 ? Math.abs(row.remaining) + " over" : row.remaining}</Text> }),
      actions(row => <ActionMenu label={`Actions for ${row.product_name}, batch ${row.batch_no}`}
        isDisabled={!data.settings.enabled || (!row.quantity && !row.placements.length) || !data.locations.some(l => l.is_active)}>
        <MenuItem sx={navbar.menuItem} icon={<FiShuffle />} onClick={() => open("move", row)}>
          {row.remaining < 0 ? "Release excess" : "Move stock"}
        </MenuItem>
      </ActionMenu>),
    ],
    checks: [
      column("checked_at", "Checked", { Cell: row => timestamp.format(new Date(row.checked_at)) }),
      column("operator", "By", { secondaryOf: "checked_at" }), ...product,
      column("location_code", "Location"), column("expected", "System"), column("counted", "Physical"),
      column("difference", "Difference", { sortValue: row => row.counted - row.expected,
        Cell: row => <Badge colorScheme={row.counted === row.expected ? "green" : "orange"}>{row.counted - row.expected}</Badge> }),
    ],
    movements: [
      column("created_at", "Recorded", { Cell: row => timestamp.format(new Date(row.created_at)) }),
      column("created_by_name", "By", { secondaryOf: "created_at" }), ...product,
      column("source_code", "From", { Cell: row => row.return_origin != null
        ? <Stack spacing={1} align="start"><Badge colorScheme="blue">Return</Badge>
          <Text fontSize="xs">Original · {row.return_origin || "Unknown"}</Text></Stack>
        : locationName(row.source_code) }),
      column("destination_code", "To", { Cell: row => row.sale_invoice ? <Badge colorScheme="teal">Sold</Badge> : locationName(row.destination_code) }),
      column("quantity", "Quantity"), column("remarks", "Remarks", { Cell: row => row.remarks || "—" }),
    ],
  };
  return tables[tab].filter(field => writable || field.accessor !== "actions");
}

function RackWorkspace({ branch, branchName, writable }) {
  const toast = useToast();
  const [tab, setTab] = useState("dashboard");
  const [onlyUnassigned, setOnlyUnassigned] = useState(false);
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState(null);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState({});
  const history = tab === "movements";
  const refresh = () => setRevision(value => value + 1);
  const open = (action, row) => setDialog({ action, row });
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let loading = false;
    async function load() {
      if (loading || signal.aborted) return;
      loading = true;
      try {
        const data = await loadRacks(branch, history, signal, tab === "checks");
        if (!signal.aborted) setResult({ data, revision, history, synced: new Date() });
      } catch (error) {
        if (!signal.aborted) setResult(previous =>
          tab === "dashboard" && previous.data && previous.revision === revision && !previous.history
            ? { ...previous, syncError: errorText(error) }
            : { error: errorText(error), revision, history });
      } finally {
        loading = false;
      }
    }
    load();
    if (tab !== "dashboard") return () => controller.abort();
    const refreshVisible = () => {
      if (!document.hidden) load();
    };
    const timer = window.setInterval(refreshVisible, 30000);
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [branch, revision, history, tab]);

  if (result.revision !== revision || result.history !== history) return <Spinner aria-label="Loading rack data" />;
  if (result.error) return <Alert status="error">{result.error}<Button ml={3} onClick={refresh}>Retry</Button></Alert>;
  const { data } = result;
  const active = data.locations.filter(item => item.is_active);
  const count = kind => active.filter(item => item.kind === kind).length;
  const term = query.trim().toLowerCase();
  const rows = (data[tab] ?? []).filter(row => !onlyUnassigned || row.remaining > 0).filter(row => !term || [
    row.full_code, row.name, row.kind_label, row.operator, row.quarantine, conditions[row.storage], row.product_name, row.batch_no, row.locations,
    row.location_code, row.source_code, row.destination_code, row.remarks, row.created_by_name,
  ].some(value => value?.toLowerCase().includes(term)));
  const enabled = data.settings.enabled;
  const printLabels = <Button size="sm" variant="outline" colorScheme="teal" leftIcon={<FiPrinter />}
    isDisabled={!active.length} onClick={() => open("label")}>Print all QR labels</Button>;
  return <Stack spacing={3}>
    <Flex align="center" gap={3} wrap="wrap">
      <Badge px={3} py={1} borderRadius="full" colorScheme={enabled ? "green" : "orange"}>
        {enabled ? "Enabled" : "Disabled"}
      </Badge>
      <Text flex="1 1 15rem" fontSize="sm" color={colors.textSecondary}>
        {!writable ? "Read-only access" : enabled ? "Sales deduct assigned stock automatically."
          : "Set up locations now. Enable rack management in Settings to move stock."}
      </Text>
      <RefreshButton onClick={refresh}>Refresh</RefreshButton>
      {writable && <Button variant={enabled ? "outline" : "solid"} colorScheme="teal"
        leftIcon={<FiSettings />} onClick={() => open("settings")}>Settings</Button>}
    </Flex>
    {tab !== "dashboard" && <SummaryCards mb={0} icons={[FiGrid, FiLayers, FiBox, FiPackage]} stats={[
      ["Active racks", count("rack")], ["Shelves", count("shelf")], ["Bins", count("bin")],
      ["Batches with unassigned stock", data.batches.filter(row => row.remaining > 0).length],
    ]} />}
    <SimpleGrid className="rack-tabs" gap={1} p={1} borderWidth="1px" rounded="xl" bg={colors.backgroundLight}>
      {Object.entries(tabs).map(([key, [label, icon]]) => <Button key={key} aria-pressed={tab === key}
        colorScheme={tab === key ? "teal" : "gray"} variant={tab === key ? "solid" : "ghost"}
        fontSize="sm" h="auto" minH={10} whiteSpace="normal" py={2} px={2} gap={2}
        onClick={() => { setTab(key); setQuery(""); setOnlyUnassigned(false); }}><Icon as={icon} />{label}</Button>)}
    </SimpleGrid>
    {tab === "dashboard" ? (
      <RackDashboard data={data} branchName={branchName} printLabels={printLabels} synced={result.synced} syncError={result.syncError} onMove={writable && enabled ? (batch, source, destination) =>
          open("move", { ...batch, dragSource: source, dragTarget: destination }) : null} addLocation={writable ? () => open("location") : null}
        viewBatch={number => { setTab("batches"); setQuery(number); setOnlyUnassigned(!number); }} />
    ) : <>
    <Flex className="rack-controls" align="center" wrap="wrap" gap={3}>
      {tab === "batches" && <Button size="sm" colorScheme="teal" aria-pressed={onlyUnassigned}
        variant={onlyUnassigned ? "solid" : "outline"} onClick={() => setOnlyUnassigned(!onlyUnassigned)}>
        Unassigned only
      </Button>}
      <Box flex="1 1 16rem"><SearchFilter label={"Search " + tabs[tab][0].toLowerCase()} value={query}
        onChange={e => setQuery(e.target.value)} /></Box>
      {writable && tab === "checks" && <Button isDisabled={!enabled || !active.length} onClick={() => open("check")}>Record count</Button>}
      {tab === "locations" && printLabels}
      {writable && tab === "locations" && <Button variant="outline" onClick={() => open("bulk")}>Bulk create</Button>}
      {writable && tab === "locations" && <Button leftIcon={<FiPlus />} colorScheme="teal"
        onClick={() => open("location")}>Add location</Button>}
      {writable && tab === "preferences" && <Button leftIcon={<FiPlus />} colorScheme="teal"
        isDisabled={!active.length} onClick={() => open("preference")}>Add preference</Button>}
    </Flex>
    {["preferences", "batches"].includes(tab) && !active.length &&
      <Alert status="info">Add an active location in Locations first.</Alert>}
    {tab === "batches" && data.batches.some(row => row.remaining < 0) &&
      <Alert status="warning">Some allocations exceed physical stock. Check the physical count and release excess units from their recorded locations.</Alert>}
    <Box minW={0}>
      <DataTable containerName="rack-page" key={tab + query + onlyUnassigned} columns={rackColumns(tab, open, writable, data)} data={rows}
        emptyMessage={term ? "No matches found." : onlyUnassigned ? "No unassigned stock." : tabs[tab][2]} />
    </Box>
    </>}
    {dialog?.action === "label" && <RackLabel row={dialog.row} locations={active} branchName={branchName} close={() => setDialog(null)} />}
    {dialog && dialog.action !== "label" && <RackDialog dialog={dialog} data={data} close={() => setDialog(null)} saved={() => {
      setDialog(null);
      setQuery("");
      refresh();
      toast({ status: "success", duration: 2200, position: "top-right", title: dialog.action === "move" ? "Stock moved" : "Changes saved" });
    }} />}
  </Stack>;
}

export default function RackManagement() {
  const { user, role } = useAuth();
  const writable = [ROLES.ADMIN, ROLES.SUPER_ADMIN].includes(role);
  const assigned = Number(user?.branch);
  const [result, setResult] = useState({});
  const [attempt, retry] = useState(0);
  const [selected, select] = useState(null);
  useEffect(() => {
    if (!writable) return;
    const controller = new AbortController();
    list("branches", true, controller.signal).then(rows => {
      if (!controller.signal.aborted) setResult({ rows, attempt });
    }).catch(err => {
      if (!controller.signal.aborted) setResult({ error: errorText(err), attempt });
    });
    return () => controller.abort();
  }, [writable, attempt]);
  const branches = writable ? result.rows : assigned ? [{ id: assigned, name: user.branch_name || "Assigned branch" }] : [];
  const branch = branches?.find(item => item.id === (selected ?? assigned)) ?? branches?.[0];
  return <Box minW={0} className="rack-page">
    <PageNavigation fallback={writable ? "/inventory/overview" : "/dashboard"} />
    <PageHeader title="Rack Management" mb={3} subtitle="Monitor stock by rack, shelf and bin.">
      {branch && !result.error && (
        <Box w={{ base: "100%", md: "19rem" }}>
          <SelectInput label="Branch" value={branch.id} isDisabled={branches.length === 1} sx={{ _disabled: { opacity: 1 } }}
            onChange={e => select(Number(e.target.value))}>
            {branches.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </SelectInput>
        </Box>
      )}
    </PageHeader>
    {writable && result.attempt !== attempt ? <Spinner /> : result.error ?
      <Alert status="error">{result.error}<Button ml={3} onClick={() => retry(n => n + 1)}>Retry</Button></Alert>
      : !branch ? <Alert status="info">No active branch available.</Alert> : <>
        <RackWorkspace branchName={branch.name} key={branch.id} branch={branch.id} writable={writable} />
      </>}
  </Box>;
}
