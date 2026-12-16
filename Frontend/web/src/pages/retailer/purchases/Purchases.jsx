import ReportPage from "../../shared/reports/ReportPage";
import { loadInventory } from "../inventory/inventoryApi";
import PlanSummary from "../inventory/PlanSummary";
import { purchases } from "./catalog";
import PurchaseAction from "./PurchaseAction";

export default function Purchases({ section, title }) {
  return (
    <ReportPage title={title} report={purchases[section]} loadReport={loadInventory}
      Action={PurchaseAction} fallback={section === "purchases-list" ? "/dashboard" : "/purchases"}>
      {({ access, notice }) => <PlanSummary access={access} notice={notice} />}
    </ReportPage>
  );
}
