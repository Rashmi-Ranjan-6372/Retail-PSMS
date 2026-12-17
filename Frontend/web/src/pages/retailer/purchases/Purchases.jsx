import { useNavigate, useParams } from "react-router-dom";
import ReportPage from "../../shared/reports/ReportPage";
import { loadInventory } from "../inventory/inventoryApi";
import PlanSummary from "../inventory/PlanSummary";
import { purchases } from "./catalog";
import PurchaseAction, { PurchaseForm } from "./PurchaseAction";

export default function Purchases({ section, title }) {
  const { scanId } = useParams();
  const navigate = useNavigate();
  if (section === "invoice-review") {
    return <PurchaseForm key={scanId} reviewId={scanId} report={purchases["purchases-list"]}
      close={() => navigate("/inventory/overview", { replace: true })} />;
  }

  return (
    <ReportPage title={title} report={purchases[section]} loadReport={loadInventory}
      Action={PurchaseAction} fallback={section === "purchases-list" ? "/dashboard" : "/purchases"}>
      {({ access, notice }) => <PlanSummary access={access} notice={notice} />}
    </ReportPage>
  );
}
