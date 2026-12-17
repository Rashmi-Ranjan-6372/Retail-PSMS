import PurchaseAction from "../purchases/PurchaseAction";
import { purchases } from "../purchases/catalog";
import PlanSummary from "./PlanSummary";
import ReportPage from "../../shared/reports/ReportPage";
import { inventory } from "./catalog";
import { loadInventory } from "./inventoryApi";
import InventoryAction from "./InventoryAction";

const pages = Object.fromEntries(Object.entries(inventory).map(([section, config]) =>
  [section, { ...config, filename: section }]
));

const stockInReport = { ...purchases["purchases-list"], action: "Stock In" };

function StockInAction({ onSaved, disabled }) {
  return <PurchaseAction report={stockInReport} onSaved={onSaved} disabled={disabled} />;
}

export default function Inventory({ section, title }) {
  const report = pages[section];
  return (
    <ReportPage title={title} report={report} loadReport={loadInventory}
      Action={section === "stock-overview" ? StockInAction : report.action ? InventoryAction : undefined}
      fallback={section === "stock-overview" ? "/dashboard" : "/inventory/overview"}>
      {({ access, notice }) => <PlanSummary access={access} notice={notice} />}
    </ReportPage>
  );
}
