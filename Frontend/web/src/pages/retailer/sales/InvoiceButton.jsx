import { previousTotal } from "./catalog";
import { DatedDues } from "./PreviousDues";
import { useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Button } from "@chakra-ui/react";
import { FaPrint } from "react-icons/fa";
import { money } from "../../shared/reports/metrics";

export default function InvoiceButton({ row }) {
  const combined = Number(row.net_amount) + previousTotal(row.previous_dues || []);
  const [printing, setPrinting] = useState(false);
  function print() {
    flushSync(() => setPrinting(true));
    try {
      window.print();
    } finally {
      setPrinting(false);
    }
  }
  return <>
    <Button size="sm" variant="link" colorScheme="teal" leftIcon={<FaPrint />}
      aria-label={"Print invoice " + row.invoice_no} onClick={print}>{row.invoice_no}</Button>
    {printing && createPortal(
      <article className="sale-invoice">
        <style>{`
          .sale-invoice { display: none }
          @media print {
            body > #root, body > .platform-print { display: none !important }
            .sale-invoice { display: block; color: black; font-size: 11pt; overflow-wrap: anywhere }
            .sale-invoice h1 { font-size: 17pt; font-weight: bold }
            .sale-invoice table { width: 100%; margin: 1rem 0; border-collapse: collapse }
            .sale-invoice :is(th,td) { text-align: left; padding: 6pt; border-bottom: 1px solid #ccc }
            .sale-invoice tr { break-inside: avoid }
          }
        `}</style>
        <h1>{row.retailer_name}</h1>
        <p>{row.branch_name} · {row.date}</p>
        <p>Invoice {row.invoice_no} · {row.customer_name}</p>
        <table>
          <thead><tr><th>Items and batches</th></tr></thead>
          <tbody>{row.lines.split("\n").map((line, i) => <tr key={i}><td>{line}</td></tr>)}</tbody>
        </table>
        <p>Discount {money(row.discount)}</p>
        <p><strong>Invoice total {money(row.net_amount)}</strong></p>
        <p>Collected on this invoice {money(row.paid_amount)} · Due on this invoice {money(row.outstanding)}</p>
        <p>{row.status}</p>
        <DatedDues rows={row.previous_dues} printed />
        {row.combined_paid_at_checkout != null && <section>
          <strong>Combined total {money(combined)}</strong>
          <p>Collected at checkout {money(row.combined_paid_at_checkout)}</p>
          <p>Remaining at checkout {money(combined - Number(row.combined_paid_at_checkout))}</p>
        </section>}
      </article>, document.body)}
  </>;
}
