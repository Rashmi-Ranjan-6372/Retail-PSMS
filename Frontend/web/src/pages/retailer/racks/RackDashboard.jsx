import ScanButton from "./ScanButton";
import MonitorFrame from "./MonitorFrame";
import { conditions, directQuantities, holds } from "./storage";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Badge, Box, Button, Flex, Heading, Icon, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { FiBox, FiGrid, FiLayers, FiPlus, FiPackage, FiArrowRight, FiChevronDown, FiChevronUp } from "react-icons/fi";
import { AppModal, SearchFilter } from "../../../components/common";
import { tableDate } from "../../../components/common/table/presentation";
import { colors } from "../../../styles/common/colors";
import { localDay } from "../../../utils/reporting";
import { assignedQuantity, locateStock, matchesStatus, matchesLocation, monitorLocations, states } from "./monitoring";

const levels = [["rack", "Racks", FiGrid], ["shelf", "Shelves", FiLayers], ["bin", "Bins", FiBox]];
const panel = { rounded: "2xl", borderWidth: "1px", borderColor: colors.border, bg: colors.glass, p: 4 };

function Dot({ state }) {
  return <Box as="span" display="inline-block" rounded="full" boxSize="9px" flexShrink={0}
    bg={states[state].dot} aria-hidden />;
}

function Status({ node }) {
  return <Flex gap={1} wrap="wrap" align="center">
    <Badge colorScheme={states[node.state].color} rounded="full" px={2} py={0.5} textTransform="none">
      {states[node.state].label}
    </Badge>
    {node.maintenance && <Badge colorScheme="orange">Maintenance</Badge>}
    {node.quarantine && <Badge colorScheme="red">Hold · {holds[node.quarantine]}</Badge>}
    {node.hasReservation && node.state !== "reserved" &&
      <Badge colorScheme="blue" rounded="full" px={2} textTransform="none">Reserved</Badge>}
  </Flex>;
}

function LocationDetails({ node, close, viewBatch, onMove }) {
  return <AppModal isOpen title={node.full_code} onClose={close}
    footer={<Button variant="outline" onClick={close}>Close</Button>}>
    <Stack spacing={3}>
      <Flex align="center" justify="space-between" wrap="wrap" gap={2}>
        <Text fontWeight="semibold">{node.name || node.kind_label}</Text><Status node={node} />
      </Flex>
      {node.receiving_blocked && <Text fontWeight="semibold">Maintenance · Incoming stock blocked</Text>}
      <Text fontSize="sm">{conditions[node.storage]} · Direct capacity {node.capacity ? node.capacity + " " + node.capacity_unit : "unlimited"}</Text>
      {!node.stock.length && <Text>No stock assigned to this location or its contents.</Text>}
      {[...node.batches.values()].map(({ batch, qty }) =>
        <Stack key={batch.id} spacing={1} borderTopWidth="1px" pt={3}>
          <Flex justify="space-between" gap={2} wrap="wrap">
            <Text fontWeight="bold">{batch.product_name}</Text>
            <Text fontWeight="semibold">{qty} {batch.unit}</Text>
          </Flex>
          <Text fontSize="sm">Batch {batch.batch_no} · Expiry {tableDate(batch.expiry_date)}</Text>
          {node.stock.filter(item => item.batch.id === batch.id).map(({ placement }) =>
            <Flex key={placement.id} align="center" justify="space-between" gap={2} wrap="wrap">
              <Text fontSize="sm" overflowWrap="anywhere" color={colors.textSecondary}>
                {placement.location_code} · {placement.quantity} {batch.unit}
              </Text>
              {onMove && batch.remaining >= 0 && <Button minH="44px" colorScheme="teal" variant="outline"
                onClick={() => { close(); onMove(batch, placement.location, null); }}>Move stock</Button>}
            </Flex>)}
          {batch.reserved_qty > 0 && <Text fontSize="sm" color={colors.textInfo}>
            Reserved across this batch · {batch.reserved_qty} of {batch.quantity} {batch.unit}
          </Text>}
          <Button size="sm" variant="link" colorScheme="teal" alignSelf="start" mt={2}
            rightIcon={<FiArrowRight />} onClick={() => viewBatch(batch.batch_no)}>View batch stock</Button>
        </Stack>)}
    </Stack>
  </AppModal>;
}

function RackCard({ rack, select, matching, drag, located, showShelves, toggleShelves }) {
  const bins = rack.children.flatMap(shelf => shelf.children);
  const used = bins.filter(bin => bin.stock.length).length;
  return <Box {...panel} className="rack-card" data-located={located.has(rack.id)}
    minW={0} shadow="sm">
    <Button variant="unstyled" display="flex" h="auto" w="full" gap={2} textAlign="left" whiteSpace="normal"
      justifyContent="space-between" flexWrap="wrap" {...drag(rack)} onClick={() => select(rack)} aria-label={"Inspect " + rack.full_code}>
      <Flex as="span" align="center" gap={2} minW={0} fontSize="md" fontWeight="bold" overflowWrap="anywhere">
        <Box as="span" bg={colors.primaryBg} color={colors.textAccent} rounded="md" px={2} py={1}>{rack.code}</Box>
      </Flex>
      <Status node={rack} />
    </Button>
    <Text mt={3} fontSize="md" fontWeight="semibold" overflowWrap="anywhere">{rack.name || rack.full_code}</Text>
    <Text color={colors.textSecondary} fontSize="sm" mt={1}>
      {rack.children.length} {rack.children.length === 1 ? "shelf" : "shelves"} · {rack.batches.size} {rack.batches.size === 1 ? "batch" : "batches"}
    </Text>
    <Flex className="rack-totals" mt={1} py={2}
      align="center" justify="space-between" wrap="wrap" gap={1} fontSize="sm">
      <Text fontWeight="semibold" overflowWrap="anywhere">{rack.stock.length ? assignedQuantity(rack) + " assigned" : "No stock"}</Text>
      <Text color={colors.textSecondary}>{bins.length ? used + "/" + bins.length + " bins in use" : "No bins"}</Text>
    </Flex>
    <Box h="5px" bg={colors.borderLight} rounded="full" overflow="hidden" aria-hidden>
      <Box h="full" w={bins.length ? used / bins.length * 100 + "%" : "0%"} bg={states[rack.state].dot} />
    </Box>
    <Flex mt={3} pt={2} borderTopWidth="1px" borderColor={colors.borderLight} align="center" justify="space-between" wrap="wrap" gap={1}>
      <Button size="sm" variant="ghost" colorScheme="teal" px={2}
        rightIcon={<FiArrowRight />} onClick={() => select(rack)}>View contents</Button>
      <Button isDisabled={!rack.children.length} size="sm" variant="ghost" px={2} aria-expanded={!!rack.children.length && showShelves}
        rightIcon={rack.children.length && showShelves ? <FiChevronUp /> : <FiChevronDown />} onClick={toggleShelves}>
        Shelves
      </Button>
    </Flex>
    {showShelves && !!rack.children.length && <Stack className="rack-shelves" mt={2} spacing={1}>
      {rack.children.map(shelf => <Box className="rack-shelf" data-single={shelf.children.length === 1} data-located={located.has(shelf.id)} key={shelf.id} rounded="lg" borderWidth="1px"
        borderColor={matching.has(shelf.id) ? colors.textAccent : colors.borderLight}
        bg="transparent" px={3} py={2}>
        <Button variant="unstyled" display="flex" justifyContent="space-between" alignItems="center"
          whiteSpace="normal" h="auto" minH={8} gap={2} flexWrap="wrap" w="full" textAlign="left"
          {...drag(shelf)} onClick={() => select(shelf)} aria-label={"Inspect " + shelf.full_code}>
          <Flex className="rack-shelf-title" as="span" align="center" gap={2} fontSize="sm" overflowWrap="anywhere">
            {shelf.code}{shelf.name && " · " + shelf.name}
          </Flex>
          <Status node={shelf} />
          {shelf.stock.length > 0 && <Text as="span" flexBasis="100%" fontSize="xs" color={colors.textSecondary} fontWeight="medium" overflowWrap="anywhere">{assignedQuantity(shelf)} assigned</Text>}
        </Button>
        {!!shelf.children.length && <SimpleGrid className="rack-bins" minChildWidth="4.5rem" gap={2} mt={2}>
          {shelf.children.map(bin => <Button key={bin.id} data-located={located.has(bin.id)} size="sm" h="auto" minH={12} flexDirection="column" py={1} px={1}
            overflowWrap="anywhere" whiteSpace="normal" colorScheme={states[bin.state].color}
            variant="solid" bg={states[bin.state].color + ".100"} color={states[bin.state].color + ".900"}
            _dark={{ bg: states[bin.state].color + ".900", color: states[bin.state].color + ".100" }}
            _hover={{ boxShadow: "outline" }} gap={1}
            outline={matching.has(bin.id) ? "2px solid" : undefined} outlineColor={matching.has(bin.id) ? colors.textAccent : "transparent"}
            title={bin.full_code + " · " + states[bin.state].label + " · " + assignedQuantity(bin)}
            aria-label={"Inspect " + bin.full_code + " · " + states[bin.state].label + " · " + assignedQuantity(bin)}
            {...drag(bin)} onClick={() => select(bin)}>
            <Flex as="span" align="center" gap={1}><Dot state={bin.state} />{bin.code}</Flex>
            <Text as="span" fontSize="xs" fontWeight="medium">{assignedQuantity(bin)}</Text>
            {bin.quarantine && <Badge colorScheme="red">{holds[bin.quarantine]}</Badge>}
          </Button>)}
        </SimpleGrid>}
      </Box>)}
    </Stack>}
  </Box>;
}

export default function RackDashboard({ data, branchName, printLabels, synced, syncError, addLocation, viewBatch, onMove }) {
  const dashboard = useRef(null);
  useLayoutEffect(() => {
    if (!window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches) return;
    const cards = dashboard.current.querySelectorAll(".rack-summary > button, .rack-map > .rack-card");
    const animations = Array.from(cards, (card, index) => card.animate?.([
      { opacity: 0, translate: "0 10px" },
      { opacity: 1, translate: "0 0" },
    ], {
      duration: 300,
      delay: Math.min(index, 8) * 35,
      easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
      fill: "backwards",
    }));
    return () => animations.forEach(animation => animation?.cancel());
  }, []);
  const [showAll, setShowAll] = useState(null);
  const resetShelves = () => {
    setShowAll(null);
    setOverrides({});
  };
  const [overrides, setOverrides] = useState({});
  const [level, setLevel] = useState("rack");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const select = node => setSelectedId(node?.id ?? null);
  const today = localDay(new Date());
  const nodes = useMemo(() => monitorLocations(data, today), [data, today]);
  const selected = nodes.find(node => node.id === selectedId);
  const [drop, setDrop] = useState(null);
  const used = directQuantities(data.allocations);
  const low = nodes.filter(loc => loc.refill_at != null && (used.get(loc.id) || 0) <= loc.refill_at);
  const drag = node => !onMove ? {} : {
    draggable: !!used.get(node.id),
    onDragStart: event => {
      event.dataTransfer.setData("application/x-rack-location", String(node.id));
      event.dataTransfer.effectAllowed = "move";
    },
    onDragOver: event => { if (!node.receiving_blocked && event.dataTransfer.types.includes("application/x-rack-location")) event.preventDefault(); },
    onDrop: event => {
      event.preventDefault();
      const source = Number(event.dataTransfer.getData("application/x-rack-location"));
      if (node.receiving_blocked || !source || source === node.id) return;
      const batches = data.batches.filter(b => b.remaining >= 0 && b.placements.some(p => p.location === source));
      if (batches.length === 1) onMove(batches[0], source, node.id);
      else setDrop({ source, target: node, batches });
    },
  };
  const racks = nodes.filter(item => item.kind === "rack");
  const group = nodes.filter(item => item.kind === level);
  const term = query.trim().toLowerCase();
  const matching = new Set(group.filter(node => (!status || matchesStatus(node, status)) &&
    (!term || matchesLocation(node, term))).map(node => node.id));
  const visible = racks.filter(rack => matching.has(rack.id) ||
    rack.children.some(shelf => matching.has(shelf.id) || shelf.children.some(bin => matching.has(bin.id))));
  const hits = locateStock(nodes, term, matching);
  const located = new Set(hits.map(hit => hit.node.id));
  const unassigned = data.batches.filter(b => b.remaining > 0).length;
  return <MonitorFrame {...{ branchName, synced, syncError }}>{expanded => {
    const defaultOpen = showAll ?? (expanded || level !== "rack" || !!term);
    const allOpen = visible.every(rack => overrides[rack.id] ?? defaultOpen);
    return <Stack ref={dashboard} spacing={3}>
    {!!low.length && <Box {...panel} py={3}>
      <Text fontWeight="bold" color={colors.textWarningDark}>Refill needed · {low.length}</Text>
      <Flex gap={2} wrap="wrap" mt={2}>{low.map(loc => <Button key={loc.id} size="sm" colorScheme="orange"
        variant="outline" onClick={() => select(loc)}>{loc.full_code} · {used.get(loc.id) || 0} {loc.capacity_unit} left</Button>)}</Flex>
    </Box>}
    <SimpleGrid className="rack-summary" gap={3}>
      {levels.map(([kind, label, icon]) => {
        const items = nodes.filter(item => item.kind === kind);
        const empty = items.filter(item => item.state === "empty").length;
        return <Box key={kind} as="button" {...panel} textAlign="left" aria-pressed={level === kind}
          borderColor={level === kind ? colors.textAccent : colors.border}
          bg={level === kind ? colors.primaryBg : colors.glass} onClick={() => { setLevel(kind); setStatus(""); resetShelves(); }}>
          <Flex align="center" gap={2} fontSize="sm" fontWeight="semibold" wrap="wrap">
            <Icon as={icon} color={colors.textAccent} boxSize={5} />{label}
            <Text ml="auto" fontSize="2xl" lineHeight="short" fontWeight="bold">{items.length}</Text>
          </Flex>
          <Flex mt={2} gap={2} wrap="wrap" fontSize="sm" align="center">
            <Dot state="occupied" />{items.length - empty} in use
            <Dot state="empty" />{empty} empty
          </Flex>
        </Box>;
      })}
      <Box as="button" {...panel} textAlign="left" onClick={() => viewBatch("")}>
        <Flex align="center" gap={2} fontSize="sm" fontWeight="semibold" wrap="wrap">
          <Icon as={FiPackage} color={colors.textAccent} boxSize={5} />Unassigned
          <Text ml="auto" fontSize="2xl" lineHeight="short" fontWeight="bold" color={unassigned ? colors.textWarningDark : colors.textPrimary}>{unassigned}</Text>
        </Flex>
        <Text mt={2} fontSize="sm">{unassigned ? "View batches awaiting placement" : "All stock assigned"} →</Text>
      </Box>
    </SimpleGrid>
    <Box {...panel} py={3}>
      <Flex align="center" gap={3} wrap="wrap">
        <Heading size="md">Rack map</Heading>
        <Text fontSize="sm" color={colors.textSecondary}>{visible.length} of {racks.length} racks</Text>
        <Box className="rack-search" ml="auto" flex="1 1 18rem" maxW={{ md: "30rem" }}>
          <SearchFilter label="Locate product, batch or location" value={query}
            onChange={event => { setQuery(event.target.value); resetShelves(); }} />
        </Box>
        {!expanded && printLabels}
        {!expanded && <ScanButton branch={data.branch} locations={nodes} onSelect={row => {
          const found = nodes.find(node => node.id === row.id);
          if (!found) return "Refresh the dashboard and try again.";
          select(found);
        }} />}
        {!expanded && addLocation && <Button className="rack-add" size="sm" colorScheme="teal" leftIcon={<FiPlus />} onClick={addLocation}>Add location</Button>}
      </Flex>
      <Flex className="rack-filters" mt={3} gap={2} align="center" wrap="wrap">
        <Button size="sm" variant={status ? "ghost" : "solid"} colorScheme="teal" aria-pressed={!status}
          onClick={() => setStatus("")}>All {levels.find(([key]) => key === level)[1].toLowerCase()} · {group.length}</Button>
        {Object.entries(states).map(([key, item]) => {
          const count = group.filter(node => matchesStatus(node, key)).length;
          if (!count && status !== key) return null;
          return <Button size="sm" variant={status === key ? "solid" : "ghost"} colorScheme={status === key ? "teal" : "gray"}
            gap={2} key={key} aria-pressed={status === key} onClick={() => setStatus(status === key ? "" : key)}>
            <Dot state={key} />{key === "occupied" ? "In use" : item.label} · {count}
          </Button>;
        })}
      </Flex>
      <Flex mt={2} align="start" justify="space-between" gap={2} wrap="wrap">
        <Box as="details" fontSize="sm" color={colors.textSecondary} flex="1 1 9rem" py={1}>
          <Box as="summary" cursor="pointer">Rack map guide</Box>
          <Text mt={2}>In use includes reserved and expired stock. Near expiry means within 30 days. Select a location for batch details.
            {!expanded && onMove && <> Choose Move stock in the details.<span className="rack-drag-tip"> You can also drag stock between locations.</span></>}
          </Text>
        </Box>
        {!!visible.length && <Button size="sm" variant="ghost" colorScheme="teal" leftIcon={<FiLayers />}
          onClick={() => {
            setShowAll(!allOpen);
            setOverrides({});
          }}>
          {allOpen ? "Collapse all" : "Expand all"}
        </Button>}
      </Flex>
    </Box>
    {!!hits.length && <Box {...panel} py={3}>
      <Text role="status" fontWeight="semibold" mb={2}>{located.size} matching {located.size === 1 ? "location" : "locations"} · Assigned stock</Text>
      <Flex gap={2} wrap="wrap" maxH="12rem" overflowY="auto">
        {hits.map(({ node, batch, placement }) => <Button key={node.id + "/" + batch.id}
          onClick={() => select(node)} colorScheme="teal" variant="outline" h="auto" minH="44px"
          whiteSpace="normal" textAlign="left" py={2} px={3} fontSize="sm" flexWrap="wrap" gap={2}>
          <Badge colorScheme="teal">{node.full_code}</Badge>
          <Text as="span" overflowWrap="anywhere">{batch.product_name} · {batch.batch_no} · {placement.quantity} {batch.unit}</Text>
          {node.receiving_blocked && <Badge colorScheme="orange">Maintenance</Badge>}
          {node.quarantine && <Badge colorScheme="red">{holds[node.quarantine]}</Badge>}
        </Button>)}
      </Flex>
    </Box>}
    {visible.length ? <SimpleGrid className="rack-map">
      {visible.map(rack => <RackCard showShelves={overrides[rack.id] ?? defaultOpen}
        toggleShelves={() => setOverrides(prev => ({ ...prev, [rack.id]: !(prev[rack.id] ?? defaultOpen) }))}
        located={located} drag={expanded ? () => ({}) : drag} key={rack.id} rack={rack} select={select} matching={status || term ? matching : new Set()} />)}
    </SimpleGrid> : <Box {...panel} py={8} textAlign="center">
      <Icon as={FiGrid} boxSize={8} color={colors.textAccent} mb={2} />
      <Text fontWeight="semibold">{!racks.length ? "No active racks in this branch" : "No matching locations"}</Text>
      {!expanded && !racks.length && addLocation ? <Button mt={3} onClick={addLocation} colorScheme="teal">Create first rack</Button>
        : !!racks.length && <Button mt={3} onClick={() => { setLevel("rack"); setQuery(""); setStatus(""); resetShelves(); }}>Show all racks</Button>}
    </Box>}
    {drop && <AppModal isOpen title={"Move to " + drop.target.full_code} onClose={() => setDrop(null)}>
      <Stack>{drop.batches.length ? drop.batches.map(batch => <Button key={batch.id} onClick={() => {
        onMove(batch, drop.source, drop.target.id);
        setDrop(null);
      }}>{batch.product_name} · {batch.batch_no}</Button>) : <Text>Check excess allocations in Batch stock before moving.</Text>}</Stack>
    </AppModal>}
    {selected && <LocationDetails onMove={expanded ? null : onMove} node={selected} close={() => select(null)} viewBatch={viewBatch} />}
    </Stack>;
  }}</MonitorFrame>;
}
