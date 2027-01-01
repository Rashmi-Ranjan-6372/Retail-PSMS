import ReceiptPrintButton from "../../../components/common/buttons/ReceiptPrintButton";
import DownloadButton from "../../../components/common/buttons/DownloadButton";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { createPortal, flushSync } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { Alert, Button, Flex, Select, Stack, Text } from "@chakra-ui/react";
import { FaEye } from "react-icons/fa";
import api from "../../../api/api";
import defaultLogo from "../../../assets/pharmacy-icons/pharmacy-logo.svg?inline";
import { ENDPOINTS } from "../../../api/endpoints";
import { AccentButton, OutlineButton, PageHeader } from "../../../components/common";
import { formButton } from "../../../styles/components/buttons";
import { money } from "../../shared/reports/metrics";
import { invoiceDateTime, previousTotal } from "./catalog";
import { DatedDues } from "./PreviousDues";

function downloadBill(bill) {
  // Reuse the itemized print layout without including app scripts or session data.
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    flushSync(() => root.render(<BillContent bill={bill} />));
    const html = `<!doctype html><html><head><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Customer bill</title><style>${billStyles}
      * { box-sizing: border-box } body { font: 14px/1.5 sans-serif }
      h1, p { margin: 0 } .print-sale { display: block }
      </style></head><body><div class="print-sale">${container.innerHTML}</div></body></html>`;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    link.download = "Bill-" + bill.invoice_no + ".html";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  } finally {
    root.unmount();
  }
}

export default function InvoiceButton({ row }) {
  const navigate = useNavigate();
  const saleId = row.invoice_no ? row.id : row.sale_id;
  const number = row.invoice_no || row.reference_no;
  if (!saleId) return number || "—";

  async function download() {
    const { data } = await api.get(ENDPOINTS.SALES + saleId + "/");
    downloadBill(data.data);
  }

  return <Flex gap={1} align="center" wrap="wrap">
    <Button size="sm" whiteSpace="normal" overflowWrap="anywhere" variant="link" colorScheme="teal" leftIcon={<FaEye />}
      aria-label={"View customer bill " + number}
      onClick={() => navigate(`/sales/${saleId}/bill`)}>{number}</Button>
    <DownloadButton label={"Download customer bill " + number} onDownload={download} />
  </Flex>;
}

export function SaleBill({ saleId }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [bill, setBill] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [paper, setPaper] = useState("standard");
  const [logoReady, setLogoReady] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api.get(ENDPOINTS.SALES + saleId + "/", { signal: controller.signal })
      .then(({ data }) => setBill(data.data))
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [saleId, attempt]);

  return <Stack spacing={4} minW={0}>
    <PageHeader title="Sales invoice" />
    <Flex gap={2} wrap="wrap">
      <OutlineButton sx={formButton} onClick={() => navigate("/sales", { replace: true })}>Sales history</OutlineButton>
      <OutlineButton sx={formButton} onClick={() => navigate("/sales/new", { replace: true, state })}>New sale</OutlineButton>
      <Select aria-label="Printer paper" width="auto" value={paper} onChange={e => setPaper(e.target.value)}>
        <option value="standard">Standard paper</option>
        <option value="80">Thermal 80 mm</option>
        <option value="58">Thermal 58 mm</option>
      </Select>
      <ReceiptPrintButton component={AccentButton} sx={formButton} reference={bill?.invoice_no}
        isDisabled={!bill || !logoReady}>Print / Save PDF</ReceiptPrintButton>
    </Flex>
    {failed ? <Alert status="error" flexWrap="wrap" gap={2}>
      <Text>Could not load this bill. Retry here without repeating checkout.</Text>
      <OutlineButton sx={formButton} onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>Retry</OutlineButton>
    </Alert> : !bill && <Text role="status">Loading bill…</Text>}
    {bill && <>
      <style>{billStyles}</style>
      {paper !== "standard" && <>
        <Text fontSize="sm">Select {paper} mm roll paper in the print dialog and disable headers and footers.</Text>
        <style>{thermalStyles(paper)}</style>
      </>}
      <BillContent bill={bill} onLogoReady={() => setLogoReady(true)} />
      {createPortal(<div className="print-sale"><BillContent bill={bill} /></div>, document.body)}
    </>}
  </Stack>;
}

function BillContent({ bill, onLogoReady }) {
  const combined = Number(bill.net_amount) + previousTotal(bill.previous_dues || []);
  const credit = Number(bill.due_amount) - Number(bill.outstanding);
  const logoUrl = bill.invoice_logo || defaultLogo;
  return <article className="sale-invoice">
    <img className="invoice-watermark" src={logoUrl} alt="" aria-hidden="true"
      onLoad={onLogoReady} onError={event => { event.currentTarget.hidden = true; onLogoReady?.(); }} />
    <header>
      <div>
        <h1>{bill.retailer_name}</h1>
        {bill.retailer_address && <p>{bill.retailer_address}</p>}
        <p>{bill.branch_name}{bill.branch_address && bill.branch_address !== bill.retailer_address && " · " + bill.branch_address}</p>
        {bill.phone && <p>Phone {bill.phone}</p>}
        {bill.gst_number && <p>GSTIN {bill.gst_number}</p>}
        {bill.license_number && <p>Licence {bill.license_number}</p>}
      </div>
    </header>
    <div className="invoice-meta">
      <div><strong>Invoice {bill.invoice_no}</strong><p>{invoiceDateTime(bill)}</p></div>
      <div><strong>{bill.customer_name || "Walk-in customer"}</strong>
        {bill.customer_mobile && <p>Mobile {bill.customer_mobile}</p>}</div>
    </div>
    <table>
      <thead><tr><th>Item / Batch</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
      <tbody>{bill.items.map(item => <tr key={item.id}>
        <td><strong>{item.product_name}</strong>
          <small>Batch {item.batch_no} · Exp {item.expiry_date}</small>
          <small>{item.loose_sale_allowed ? "Loose units" : "Pack"}</small>
          {Number(item.free_qty) > 0 && <small>Free {item.free_qty}</small>}
          {Number(item.discount) > 0 && <small>Discount {item.discount_type === "FLAT" ? money(item.discount) : item.discount + "%"}</small>}
          {Number(item.tax_amount) > 0 && <small>Tax {item.tax_percent}% · {money(item.tax_amount)}</small>}
        </td>
        <td>{item.qty}</td><td>{money(item.unit_price)}</td><td>{money(item.amount)}</td>
      </tr>)}</tbody>
    </table>
    <div className="invoice-totals">
      <p>Subtotal <span>{money(bill.total_amount)}</span></p>
      <p>Invoice discount <span>{money(bill.discount)}</span></p>
      <p className="invoice-net">Invoice total <span>{money(bill.net_amount)}</span></p>
      {bill.exchange ? <>
        <p>Exchange for <span>{bill.exchange.original}</span></p>
        <p>Return {bill.exchange.return_no} <span>{money(bill.exchange.value)}</span></p>
        <p>Original balance reduced <span>{money(Number(bill.exchange.value) - Number(bill.exchange.credit) - Number(bill.exchange.refund))}</span></p>
        <p>Exchange credit <span>{money(bill.exchange.credit)}</span></p>
        <p>Collected {bill.payment_methods?.filter(method => method !== "EXCHANGE").join(", ")} <span>{money(bill.exchange.collected)}</span></p>
        {Number(bill.exchange.refund) > 0 && <p>Refund <span>{money(bill.exchange.refund)}</span></p>}
      </> : <p>Paid {bill.payment_methods?.join(", ")} <span>{money(bill.paid_amount)}</span></p>}
      {credit > 0 && <p>Return credit <span>{money(credit)}</span></p>}
      <p>Balance due <strong>{money(bill.outstanding)}</strong></p>
      <p>Status <strong>{bill.status === "COMPLETED" ? bill.balance_status : bill.status}</strong></p>
    </div>
    <DatedDues rows={bill.previous_dues} printed />
    {bill.combined_paid_at_checkout != null && <section>
      <strong>Combined total {money(combined)}</strong>
      <p>Collected at checkout {money(bill.combined_paid_at_checkout)}</p>
      <p>Remaining at checkout {money(combined - Number(bill.combined_paid_at_checkout))}</p>
    </section>}
  </article>;
}

const billStyles = `
  .print-sale { display: none }
  .sale-invoice .invoice-watermark {
    position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
    width: 55%; max-width: 380px; height: auto; max-height: 65%; object-fit: contain;
    opacity: 0.07; pointer-events: none; user-select: none; z-index: -1;
  }
  .sale-invoice { position: relative; isolation: isolate; width: 100%; max-width: 820px; margin: auto; padding: clamp(12px, 3vw, 36px);
    background: white; color: #182628; border: 1px solid #d8e2e2; border-radius: 12px;
    font-size: 14px; overflow-wrap: anywhere; font-variant-numeric: tabular-nums }
  .sale-invoice header, .sale-invoice .invoice-meta { display: flex; gap: 16px; align-items: center }
  .sale-invoice header { border-bottom: 2px solid #14756d; padding-bottom: 16px }
  .sale-invoice h1 { font-weight: 700; font-size: 22px }
  .sale-invoice .invoice-meta { justify-content: space-between; flex-wrap: wrap; margin: 18px 0 }
  .sale-invoice table { width: 100%; border-collapse: collapse }
  .sale-invoice :is(th,td) { padding: 10px 6px; text-align: right; vertical-align: top; border-bottom: 1px solid #d8e2e2 }
  .sale-invoice :is(th,td):first-child { text-align: left }
  .sale-invoice th { background: #edf6f5 }
  .sale-invoice small { display: block; color: #475858 }
  .sale-invoice .invoice-totals { margin: 16px 0 0 auto; max-width: 340px; break-inside: avoid }
  .invoice-totals p { display: flex; gap: 10px; justify-content: space-between; padding: 4px 0 }
  .invoice-net { border-block: 1px solid #adc9c7; font-weight: bold; font-size: 1.15em }
  .sale-invoice section { margin-top: 16px }
  @media screen and (max-width: 540px) {
    .sale-invoice { font-size: 12px }
    .sale-invoice :is(th,td) { padding: 8px 2px }
    .sale-invoice h1 { font-size: 17px }
  }
  @media print {
    body > :not(.print-sale) { display: none !important }
    .print-sale { display: block }
    .sale-invoice .invoice-watermark { print-color-adjust: exact }
    .sale-invoice { max-width: none; padding: 0; border: 0; font-size: 10pt }
    .sale-invoice tr { break-inside: avoid }
  }
`;

function thermalStyles(paper) {
  return `@media print {
    @page { margin: 0 }
    .print-sale .sale-invoice { width: ${paper === "58" ? 48 : 72}mm; margin: 0 auto;
      font: 9pt/1.35 monospace; color: black; padding: 2mm 0; }
    .print-sale .invoice-watermark { filter: grayscale(1) }
    .print-sale .sale-invoice h1 { font-size: 12pt }
    .print-sale .sale-invoice header { flex-direction: column; text-align: center; gap: 1mm; padding-bottom: 2mm; border-color: black }
    .print-sale .invoice-meta { margin: 2mm 0; display: block }
    .print-sale .sale-invoice table, .print-sale tbody { display: block }
    .print-sale thead { display: none }
    .print-sale tr { display: grid; grid-template-columns: auto auto auto;
      border-bottom: 1px dashed black; break-inside: avoid; padding: 1mm 0 }
    .print-sale .sale-invoice td { padding: 0; border: none; text-align: left; min-width: 0 }
    .print-sale td:first-child { grid-column: 1 / -1 }
    .print-sale td:nth-child(2)::after { content: " × " }
    .print-sale td:last-child { text-align: right; font-weight: bold }
    .print-sale .sale-invoice small { color: black; font-size: 8pt }
    .print-sale .invoice-totals p { gap: 1mm; padding: 1mm 0 }
  }`;
}
