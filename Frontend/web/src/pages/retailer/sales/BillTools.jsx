import { useEffect, useState } from "react";
import { Flex, Stack, Text, useToast } from "@chakra-ui/react";
import { Alert, AppModal, BaseButton, OutlineButton } from "../../../components/common";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import useAuth from "../../../hooks/useAuth";
import { money } from "../../shared/reports/metrics";
import { formButton } from "../../../styles/components/buttons";
import InsightForm from "../../shared/insights/InsightForm";
import { errorText } from "../../shared/records/errorText";

function History({ branch, customer, repeat, occupied }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const params = { section: "timeline", branch, customer };
    api.get(ENDPOINTS.INSIGHTS, { params, signal: controller.signal })
      .then(({ data }) => setRows(data.rows))
      .catch(err => { if (!controller.signal.aborted) setError(errorText(err)); });
    return () => controller.abort();
  }, [branch, customer]);

  if (error) return <Alert status="error">{error}</Alert>;
  if (!rows) return <Text>Loading history…</Text>;
  if (!rows.length) return <Text>No previous transactions in this branch.</Text>;
  return <Stack spacing={4}>
    <Text>{occupied ? "Hold or clear the current bill to repeat a sale." :
      "Repeat copies original paid quantities for review at current prices. Check stock and prescription requirements again."}</Text>
    {rows.map(row => (
      <Stack key={row.event + row.reference} borderTopWidth="1px" pt={3}>
        <Text fontWeight="bold">{row.event} · {row.reference} · {money(row.amount)}</Text>
        <Text fontSize="sm">{new Date(row.date).toLocaleString()}</Text>
        {row.event === "Return" && <Text>Refunded {money(row.refund)}</Text>}
        {row.lines && <>
          <Text>{row.lines.map(line => line.name + " × " + line.qty).join(", ")}</Text>
          <Text>Outstanding {money(row.outstanding)}</Text>
          <BaseButton isDisabled={occupied} onClick={() => repeat(row.lines)}>Repeat bill</BaseButton>
        </>}
      </Stack>
    ))}
  </Stack>;
}

function savedBills(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
}

export default function BillTools({ form, lines, query, restore, reset, busy }) {
  const { user } = useAuth();
  const key = ["heldBills", user.id ?? user.username, user.retailer, form.branch].join(".");
  const [held, setHeld] = useState(() => savedBills(key));
  const [dialog, setDialog] = useState("");
  const [loading, setLoading] = useState(false);
  const toast = useToast();
  const close = () => setDialog("");
  const occupied = lines.length > 0;

  function store(rows) {
    try {
      sessionStorage.setItem(key, JSON.stringify(rows));
      setHeld(rows);
      return true;
    } catch {
      toast({ status: "error", title: "Browser storage unavailable. Bill unchanged." });
      return false;
    }
  }

  function hold() {
    const draft = { time: Date.now(), form: { ...form, dues: null, paid_amount: "0", partial: false }, lines, query };
    if (store([...held, draft])) {
      reset();
      toast({ status: "success", title: "Bill held in this tab. Stock is not reserved." });
    }
  }

  async function load(draft) {
    setLoading(true);
    try {
      await restore(draft);
      if (held.includes(draft)) store(held.filter(row => row !== draft));
      close();
    } catch (error) {
      toast({ status: "error", title: error.response ? errorText(error) : error.message });
    } finally {
      setLoading(false);
    }
  }

  return <Flex wrap="wrap" gap={2} mb={4}>
    <OutlineButton sx={formButton} isDisabled={busy || !occupied} onClick={hold}>Hold bill</OutlineButton>
    <OutlineButton sx={formButton} isDisabled={busy || !held.length} onClick={() => setDialog("Held bills")}>
      Held bills ({held.length})
    </OutlineButton>
    {form.customer && <OutlineButton sx={formButton} isDisabled={busy}
      onClick={() => setDialog("Customer history")}>History &amp; repeat</OutlineButton>}
    <OutlineButton sx={formButton} isDisabled={busy} onClick={() => setDialog("Lost sale")}>Lost sale</OutlineButton>
    {dialog && <AppModal isOpen onClose={() => !loading && close()} title={dialog} size="xl">
      {dialog === "Held bills" && <Stack spacing={4}>
        <Text>{occupied ? "Hold or clear the current bill before resuming." :
          "Saved in this tab only. Recheck quantities, prices, previous dues and payment before checkout."}</Text>
        {held.map(draft => <Flex key={draft.time} align="center" gap={2} wrap="wrap">
          <Text flex={1}>{new Date(draft.time).toLocaleString()} · {draft.lines.length} items</Text>
          <BaseButton isDisabled={occupied || loading} onClick={() => load(draft)}>Resume</BaseButton>
          <BaseButton colorScheme="red" variant="ghost" isDisabled={loading}
            onClick={() => store(held.filter(row => row !== draft))}>Discard</BaseButton>
        </Flex>)}
      </Stack>}
      {dialog === "Customer history" && <History branch={form.branch} customer={form.customer}
        occupied={occupied || loading} repeat={items => load({
          form: { branch: form.branch, customer: form.customer, search: form.search, discount: "0", payment_method: "CASH" },
          lines: items.map(line => ({ product: line.product, qty: String(line.qty), name: line.name })),
        })} />}
      {dialog === "Lost sale" && <InsightForm branch={form.branch} section="lost" initialProduct={query}
        onSaved={() => { close(); toast({ status: "success", title: "Unfilled demand recorded" }); }} />}
    </AppModal>}
  </Flex>;
}
