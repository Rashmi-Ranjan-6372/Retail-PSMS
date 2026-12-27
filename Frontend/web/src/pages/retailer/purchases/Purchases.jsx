import InsightLinks from "../../shared/insights/InsightLinks";
import { useNavigate, useParams } from "react-router-dom";
import ReportPage from "../../shared/reports/ReportPage";
import { loadInventory } from "../inventory/inventoryApi";
import PlanSummary from "../inventory/PlanSummary";
import { itemDetails, purchases } from "./catalog";
import PurchaseAction, { PurchaseForm } from "./PurchaseAction";

function PurchaseItems({ row }) {
  return row.items?.map((item, index) => (
    <div key={item.id ?? index}><strong>{item.product_name}</strong> · {itemDetails(item)}</div>
  )) ?? "—";
}

const reports = Object.fromEntries(Object.entries(purchases).map(([key, report]) => [
  key, report.columns.lines ? { ...report, extraFields: ["items"], cells: { lines: PurchaseItems } } : report,
]));

export default function Purchases({ section, title }) {
  const { scanId } = useParams();
  const navigate = useNavigate();
  if (section === "invoice-review") {
    return <PurchaseForm key={scanId} reviewId={scanId} report={purchases["purchases-list"]}
      close={() => navigate("/inventory/overview", { replace: true })} />;
  }

  return (
    <ReportPage title={title} report={reports[section]} loadReport={loadInventory}
      Action={PurchaseAction} fallback={section === "purchases-list" ? "/dashboard" : "/purchases"}>
      {({ access, notice }) => <>
        <PlanSummary access={access} notice={notice} />
        {section === "purchases-list" && <InsightLinks sections={["suppliers", "returns"]} />}
      </>}
    </ReportPage>
  );
}
