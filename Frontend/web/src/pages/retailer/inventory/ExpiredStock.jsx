import { useEffect, useState } from "react";
import { Alert, Box, Button, Checkbox, Flex, IconButton, Menu, MenuButton, MenuItem, MenuList, Portal, Stack, Text, useToast } from "@chakra-ui/react";
import { AppModal, DataTable, Pagination, SelectInput,
  StatusBadge, TableLoader, TextInput } from "../../../components/common";
import { FaEllipsisV, FaRedo, FaTrashAlt, FaUndo } from "react-icons/fa";
import { colors } from "../../../styles/common/colors";
import navbarStyles from "../../../styles/components/layout/navbar";
import { tableActionButton } from "../../../styles/components/buttons/iconButton";
import { expiryFilters, expirySummary } from "../../../styles/components/layout/expiryManagement";
import { detail, formatDate } from "./expiryColumns";
import { removalPreview } from "./expiry";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { errorText } from "../../shared/records/errorText";
import { money } from "../../shared/reports/metrics";

const endpoint = ENDPOINTS.EXPIRED_STOCK;

function ConfirmAction({ batch, action, close, onSaved }) {
  const returning = action === "return";
  const [quantity, setQuantity] = useState(String(batch.quantity));
  const [credit, setCredit] = useState("");
  const [notes, setNotes] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const preview = removalPreview(batch, quantity, returning ? credit : "0");

  async function submit(event) {
    event.preventDefault();
    if (!preview || !confirmed || saving || !notes.trim()) return;
    setSaving(true);
    try {
      await api.post(endpoint, {
        batch: batch.id, action, quantity: Number(quantity), available: batch.quantity, unit_cost: batch.unit_cost,
        credit: returning ? credit : "0", notes: notes.trim(),
      });
      onSaved();
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  }

  return (
    <AppModal isOpen title={returning ? "Return to supplier" : "Dispose stock"}
      onClose={() => !saving && close()}>
      <Stack as="form" spacing={4} onSubmit={submit}>
        <Box sx={expirySummary}>
          <Text fontWeight="bold">{batch.product} · {batch.batch}</Text>
          <Text>{batch.branch} · Expired {formatDate(batch.expiry)}</Text>
          <Text>{batch.quantity} units at {money(batch.unit_cost)} each</Text>
          {returning && <Text>Supplier · {batch.supplier}</Text>}
        </Box>
        <TextInput label="Units to remove" type="number" min={1} max={batch.quantity} step={1}
          isRequired value={quantity} onChange={event => { setQuantity(event.target.value); setConfirmed(false); }} />
        {returning && <TextInput label="Confirmed supplier credit (₹)" type="number" min={0}
          step="0.01" isRequired value={credit} onChange={event => { setCredit(event.target.value); setConfirmed(false); }} />}
        <TextInput label={returning ? "Supplier reference or notes" : "Disposal reference or notes"}
          maxLength={255} isRequired value={notes} onChange={event => setNotes(event.target.value)} />
        {preview && <Flex sx={expirySummary} justify="space-between" gap={3} wrap="wrap">
          <Box>Stock cost<Text fontWeight="bold">{money(preview.cost)}</Text></Box>
          <Box textAlign="right">Loss<Text fontWeight="bold" color={colors.textDanger}>{money(preview.loss)}</Text></Box>
        </Flex>}
        {!preview && <Text color="red.600" fontSize="sm">
          Enter a whole number of available units.{returning && " Enter credit from zero up to the cost of those units."}
        </Text>}
        <Checkbox isChecked={confirmed} onChange={event => setConfirmed(event.target.checked)}>
          {returning ? "I have returned these units to the supplier." : "I confirm these units have been disposed of."}
        </Checkbox>
        <Text fontSize="sm">Saving removes these units from stock and records the action permanently.</Text>
        {error && <Alert status="error">{error}</Alert>}
        <Flex justify="end" gap={3}>
          <Button type="button" onClick={close} isDisabled={saving}>Cancel</Button>
          <Button type="submit" colorScheme={returning ? "teal" : "red"} isLoading={saving}
            isDisabled={!confirmed || !preview || !notes.trim()}>
            {returning ? "Record return" : "Record disposal"}
          </Button>
        </Flex>
      </Stack>
    </AppModal>
  );
}

// The API supplies one page at a time, so avoid sorting just the visible rows.
function column(accessor, Header, Cell, align = "left") {
  return { accessor, Header, Cell, align, sortable: false };
}

const product = column("product", "Product / Batch", row => detail(row.product, "Batch " + row.batch));
const location = column("branch", "Branch / Supplier", row => detail(row.branch, row.supplier || "No supplier linked"));
const units = column("quantity", "Units", row => row.quantity.toLocaleString("en-IN"), "right");
const cost = column("cost", "Stock cost", row => money(row.cost), "right");

const historyColumns = [
  column("date", "Recorded by", row => detail(row.user || "Not recorded",
    new Date(row.date).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }))),
  column("action", "Action / Ref.", row => detail(row.action, row.reference)),
  column("product", "Product / Batch", row => detail(row.product, row.batch + " · Exp " + formatDate(row.expiry))),
  location, units, cost,
  column("credit", "Credit", row => money(row.credit), "right"),
  column("loss", "Loss", row => money(row.loss), "right"),
  column("notes", "Notes", row => row.notes || "—"),
];

export default function ExpiredStock({ section }) {
  const [query, setQuery] = useState({ section, search: "", page: 1, page_size: 10 });
  const [result, setResult] = useState(null);
  const [selection, setSelection] = useState(null);
  const toast = useToast();
  const loading = result?.query !== query;
  const expired = query.section === "expired";
  const history = query.section === "history";

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(() => {
      api.get(endpoint, { signal, params: query }).then(({ data }) => {
        if (!signal.aborted) setResult({ ...data, query });
      }).catch(err => {
        if (!signal.aborted) setResult({ query, error: errorText(err) });
      });
    }, query.search ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);

  const columns = [
    product, location, column("expiry", "Expiry date", row => formatDate(row.expiry)), units, cost,
    column("days", "Status", row => <StatusBadge status={expired ? "danger" : "warning"}>
      {expired ? "Expired" : row.days === 0 ? "Expires today" : row.days + " days left"}
    </StatusBadge>, "center"),
  ];
  if (expired) columns.push(column("actions", "Actions", batch => (
    <Menu placement="bottom-end">
      <MenuButton as={IconButton} icon={<FaEllipsisV />}
        aria-label={`Actions for ${batch.product}, batch ${batch.batch}`}
        sx={{ ...tableActionButton, color: colors.textSecondary }} />
      <Portal>
        <MenuList sx={{ ...navbarStyles.menuList, minW: "200px", p: 2 }} zIndex="dropdown">
          <MenuItem icon={<FaUndo />} sx={navbarStyles.menuItem} isDisabled={!batch.supplier}
            onClick={() => setSelection({ batch, action: "return" })}>Return to supplier</MenuItem>
          <MenuItem icon={<FaTrashAlt />} sx={navbarStyles.menuItem} color={colors.textDanger}
            onClick={() => setSelection({ batch, action: "dispose" })}>Dispose stock</MenuItem>
        </MenuList>
      </Portal>
    </Menu>
  ), "center"));

  return (
    <Box minW={0}>
      <Box sx={expiryFilters}>
        <Flex gap={3} direction={{ base: "column", md: "row" }}>
          {!expired && !history && <Box flex="1" minW={{ md: "220px" }}>
            <SelectInput label="Expiry window" value={query.section}
              onChange={event => setQuery({ ...query, section: event.target.value, page: 1 })}>
              {[7, 30, 60, 90].map(days => <option key={days} value={days}>Expiring within {days} days</option>)}
            </SelectInput>
          </Box>}
          <Box flex="2" minW={0}>
            <TextInput label="Search product or batch" value={query.search}
              onChange={event => setQuery({ ...query, search: event.target.value, page: 1 })} />
          </Box>
        </Flex>
        <Button colorScheme="teal" variant="outline" leftIcon={<FaRedo />} h={{ base: "44px", md: "55px" }}
          borderRadius="16px" onClick={() => setQuery({ ...query })} isLoading={loading}>Refresh</Button>
      </Box>
      {expired && <Text mb={4} fontSize="sm" color={colors.textLight}>Only unreserved units are shown. Returns require a linked supplier.</Text>}
      {loading ? <TableLoader rows={5} /> : result.error ? <Alert status="error">{result.error}</Alert> : <>
        <DataTable paged data={result.data} columns={history ? historyColumns : columns}
          emptyMessage={history ? "No recorded actions found." : "No matching batches."} />
        <Pagination page={result.page} pageSize={result.page_size} count={result.count}
          onChange={(page, page_size) => setQuery({ ...query, page, page_size })} />
      </>}
      {selection && <ConfirmAction {...selection} close={() => setSelection(null)} onSaved={() => {
        setSelection(null);
        setQuery({ ...query });
        toast({ status: "success", title: "Stock updated. See Loss History for the record." });
      }} />}
    </Box>
  );
}
