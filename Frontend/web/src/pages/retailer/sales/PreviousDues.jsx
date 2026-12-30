import DueAmount from "../../../components/common/typography/DueAmount";
import { useEffect, useState } from "react";
import { Alert, Box, Button, Checkbox, Text } from "@chakra-ui/react";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { money } from "../../shared/reports/metrics";
import { invoiceDateTime, previousTotal } from "./catalog";

export function DatedDues({ rows, printed = false }) {
  if (!rows?.length) return null;
  return <section>
    <strong>Previous outstanding at this branch{printed && " when billed"} · <DueAmount amount={previousTotal(rows)} /></strong>
    {rows.map(row => <p key={row.invoice_no}>
      {invoiceDateTime(row)} · {row.invoice_no} · <DueAmount amount={row.outstanding} />
      {row.collected != null && " · Collected " + money(row.collected)}
    </p>)}
  </section>;
}

export default function PreviousDues({ customer, branch, currentDue, included, onInclude }) {
  const [rows, setRows] = useState(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api.get(ENDPOINTS.SALES, { params: { dues_for: customer, branch }, signal }).then(({ data }) => {
      if (!signal.aborted) setRows(data.data);
    }).catch(() => {
      if (!signal.aborted) setRows(false);
    });
    return () => controller.abort();
  }, [branch, customer, attempt]);

  if (rows === null) return <Text fontSize="sm">Checking previous dues…</Text>;
  if (!rows) return <Alert status="warning" gap={2}>
    Could not load previous dues.
    <Button size="sm" onClick={() => { setRows(null); retry(n => n + 1); }}>Retry</Button>
  </Alert>;
  if (!rows.length) return null;
  return <Box borderWidth="1px" borderColor="orange.300" borderRadius="md" p={3} fontSize="sm" aria-live="polite">
    <Box maxH="130px" overflowY="auto"><DatedDues rows={rows} /></Box>
    <Checkbox mt={2} isChecked={included} onChange={event => onInclude(event.target.checked ? rows : null)}>
      Include previous dues in this bill
    </Checkbox>
    {!included && currentDue > 0 && <Text mt={2} fontWeight="bold">Total due after sale <DueAmount amount={previousTotal(rows) + currentDue} /></Text>}
    <Text mt={1} fontSize="xs">{included ? "Payment clears oldest dues first, then this invoice." : "Previous dues can also be paid separately in Receipts."}</Text>
  </Box>;
}
