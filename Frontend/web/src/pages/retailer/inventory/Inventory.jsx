import PlanSummary from "./PlanSummary";
import ReportPage from "../../shared/reports/ReportPage";
import { inventory } from "./catalog";
import { loadInventory } from "./inventoryApi";
import InventoryAction from "./InventoryAction";

const pages = Object.fromEntries(Object.entries(inventory).map(([section, config]) =>
  [section, { ...config, filename: section }]
));

export default function Inventory({ section, title }) {
  const report = pages[section];
  return (
    <ReportPage title={title} report={report} loadReport={loadInventory}
      Action={report.action ? InventoryAction : undefined}
      fallback={section === "stock-overview" ? "/dashboard" : "/inventory/overview"}>
      {({ access, notice }) => <PlanSummary access={access} notice={notice} />}
    </ReportPage>
  );
}
