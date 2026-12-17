import { useLocation, useNavigate, useParams } from "react-router-dom";
import InvoiceButton, { SaleBill } from "./InvoiceButton";
import ReportPage from "../../shared/reports/ReportPage";
import { loadInventory } from "../inventory/inventoryApi";
import PlanSummary from "../inventory/PlanSummary";
import { salesPages } from "./catalog";
import SalesAction, { Entry } from "./SalesAction";

const invoices = { ...salesPages["sales-list"], cells: { invoice_no: InvoiceButton } };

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
    <ReportPage title={title} report={section === "sales-list" ? invoices : salesPages[section]} loadReport={loadInventory}
      Action={SalesAction} fallback={section === "sales-list" ? "/dashboard" : "/sales"}>
      {({ access, notice }) => <PlanSummary access={access} notice={notice} />}
    </ReportPage>
  );
}
