import { Box, Text } from "@chakra-ui/react";
import DueAmount from "../../../components/common/typography/DueAmount";
import InsightLinks from "../../shared/insights/InsightLinks";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import InvoiceButton, { SaleBill } from "./InvoiceButton";
import ReportPage from "../../shared/reports/ReportPage";
import { loadInventory } from "../inventory/inventoryApi";
import PlanSummary from "../inventory/PlanSummary";
import { salesPages } from "./catalog";
import SalesAction, { Entry } from "./SalesAction";

function InvoiceWithPicks({ row }) {
  return <>
    <InvoiceButton row={row} />
    {!!row.rack_picks?.length && <Box as="details" fontSize="xs" mt={1} sx={{ "@media print": { display: "none" } }}>
      <Box as="summary" cursor="pointer" fontWeight="semibold">Pick locations</Box>
      {row.rack_picks.map((pick, index) => <Box key={index} my={1} whiteSpace="normal">
        <Text>{pick.product} · {pick.batch}</Text>
        <Text fontWeight="semibold">{pick.code} × {pick.qty}</Text>
      </Box>)}
    </Box>}
  </>;
}

const invoices = { ...salesPages["sales-list"], cells: { outstanding: ({ row }) => <DueAmount amount={row.outstanding} />, issuedAt: DateTimeCell, invoice_no: InvoiceWithPicks } };

const dateFormatter = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });
const timeFormatter = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });

function DateTimeCell({ row }) {
  const timestamp = Date.parse(row.created_at);
  if (!Number.isFinite(timestamp)) return row.receivedAt ?? row.issuedAt;
  return <time dateTime={row.created_at} style={{ whiteSpace: "nowrap" }}>
    {dateFormatter.format(timestamp)}<br />
    <small>{timeFormatter.format(timestamp)}</small>
  </time>;
}

function ReplacementInvoice({ row }) {
  if (!row.replacement_sale) return "—";
  return <InvoiceButton row={{ id: row.replacement_sale, invoice_no: row.replacement_invoice }} />;
}

const reports = {
  ...salesPages,
  "sales-list": invoices,
  "sales-returns": { ...salesPages["sales-returns"], cells: { replacement_invoice: ReplacementInvoice } },
  receipts: { ...salesPages.receipts, cells: { due_amount: ({ row }) => <DueAmount amount={row.due_amount} />, receivedAt: DateTimeCell, reference_no: InvoiceButton } },
};

export default function Sales({ section, title }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { saleId } = useParams();
  if (section === "sale-bill") return <SaleBill key={saleId} saleId={saleId} />;
  if (section === "new-sale") {
    const close = () => state?.fromDashboard ? navigate(-1) : navigate("/sales", { replace: true });
    const showBill = sale => navigate(`/sales/${sale.id}/bill`, { replace: true, state });
    return <Entry report={invoices} branchId={state?.branch} close={close} onSaved={showBill} />;
  }

  return (
    <ReportPage title={title} report={reports[section]} loadReport={loadInventory}
      Action={SalesAction} fallback={section === "sales-list" ? "/dashboard" : "/sales"}>
      {({ access, notice }) => <>
        <PlanSummary access={access} notice={notice} />
        {section === "sales-list" && <InsightLinks sections={["daily", "lost", "heatmap"]} />}
      </>}
    </ReportPage>
  );
}
