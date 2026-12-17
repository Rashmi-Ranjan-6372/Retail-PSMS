import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { Alert, Button, Flex, Stack, Text } from "@chakra-ui/react";
import { FaPrint } from "react-icons/fa";
import api from "../../../api/api";
import { API_BASE_URL, ENDPOINTS } from "../../../api/endpoints";
import { AccentButton, OutlineButton, PageHeader } from "../../../components/common";
import { formButton } from "../../../styles/components/buttons";
import { money } from "../../shared/reports/metrics";
import { invoiceDateTime, previousTotal } from "./catalog";
import { DatedDues } from "./PreviousDues";

export default function InvoiceButton({ row }) {
  const navigate = useNavigate();
  return <Button size="sm" variant="link" colorScheme="teal" leftIcon={<FaPrint />}
    aria-label={"View or print invoice " + row.invoice_no}
    onClick={() => navigate(`/sales/${row.id}/bill`)}>{row.invoice_no}</Button>;
}

export function SaleBill({ saleId }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [bill, setBill] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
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
      <AccentButton sx={formButton} leftIcon={<FaPrint />} onClick={() => window.print()}
        isDisabled={!bill || (Boolean(bill.retailer_logo) && !logoReady)}>Print / Save PDF</AccentButton>
    </Flex>
    {failed ? <Alert status="error" flexWrap="wrap" gap={2}>
      <Text>Could not load this bill. Retry here without repeating checkout.</Text>
      <OutlineButton sx={formButton} onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>Retry</OutlineButton>
    </Alert> : !bill && <Text role="status">Loading bill…</Text>}
    {bill && <>
      <style>{billStyles}</style>
      <BillContent bill={bill} onLogoReady={() => setLogoReady(true)} />
      {createPortal(<div className="print-sale"><BillContent bill={bill} /></div>, document.body)}
    </>}
  </Stack>;
}

function BillContent({ bill, onLogoReady }) {
  const combined = Number(bill.net_amount) + previousTotal(bill.previous_dues || []);
  const credit = Number(bill.due_amount) - Number(bill.outstanding);
  const logoUrl = bill.retailer_logo ? new URL(bill.retailer_logo, API_BASE_URL).href : null;
  return <article className="sale-invoice">
    {logoUrl && <img className="invoice-watermark" src={logoUrl} alt="" aria-hidden="true"
      onError={event => { event.currentTarget.hidden = true; }} />}
    <header>
      {logoUrl && <img src={logoUrl} alt=""
        onLoad={onLogoReady} onError={event => { event.currentTarget.hidden = true; onLogoReady?.(); }} />}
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
      <p>Paid {bill.payment_methods?.join(", ")} <span>{money(bill.paid_amount)}</span></p>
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
  .sale-invoice header img { width: 72px; height: 72px; object-fit: contain }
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
    .sale-invoice header img { width: 48px; height: 48px }
    .sale-invoice h1 { font-size: 17px }
  }
  @media print {
    body > :not(.print-sale) { display: none !important }
    .print-sale { display: block }
    .sale-invoice .invoice-watermark { position: fixed; print-color-adjust: exact }
    .sale-invoice { max-width: none; padding: 0; border: 0; font-size: 10pt }
    .sale-invoice tr { break-inside: avoid }
  }
`;
