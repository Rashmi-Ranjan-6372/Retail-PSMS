import InvoiceButton from "./InvoiceButton";
import ReportPage from "../../shared/reports/ReportPage";
import { loadInventory } from "../inventory/inventoryApi";
import PlanSummary from "../inventory/PlanSummary";
import { salesPages } from "./catalog";
import SalesAction from "./SalesAction";

const invoices = { ...salesPages["sales-list"], cells: { invoice_no: InvoiceButton } };

export default function Sales({ section, title }) {
  return (
    <ReportPage title={title} report={section === "sales-list" ? invoices : salesPages[section]} loadReport={loadInventory}
      Action={SalesAction} fallback={section === "sales-list" ? "/dashboard" : "/sales"}>
      {({ access, notice }) => <PlanSummary access={access} notice={notice} />}
    </ReportPage>
  );
}
