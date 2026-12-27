import InsightLinks from "../../shared/insights/InsightLinks";
import { damageColumns } from "./expiryColumns";
import ExpiryManagement from "./ExpiryManagement";
import PurchaseAction from "../purchases/PurchaseAction";
import { purchases } from "../purchases/catalog";
import QuickReorder, { Availability } from "./QuickReorder";
import PlanSummary from "./PlanSummary";
import ReportPage from "../../shared/reports/ReportPage";
import { inventory } from "./catalog";
import { loadInventory } from "./inventoryApi";
import InventoryAction from "./InventoryAction";

const pages = Object.fromEntries(Object.entries(inventory).map(([section, config]) =>
  [section, {
    ...config,
    filename: section,
    cells: section === "stock-overview" ? { status: Availability } : config.cells,
    tableColumns: section === "expiry-damages" ? damageColumns : undefined,
  }]
));

const stockInReport = { ...purchases["purchases-list"], action: "Stock In" };

function StockInAction({ onSaved, disabled }) {
  return <PurchaseAction report={stockInReport} onSaved={onSaved} disabled={disabled} />;
}

export default function Inventory({ section, title }) {

  const report = pages[section];
  const managingExpiry = section === "expiry-damages";
  const table = (
    <ReportPage title={managingExpiry ? "Damaged Stock" : title} embedded={managingExpiry} report={report} loadReport={loadInventory}
      Action={section === "stock-overview" ? StockInAction : report.action ? InventoryAction : undefined}
      fallback={section === "stock-overview" ? "/dashboard" : "/inventory/overview"}>
      {({ access, notice }) => <>
        <PlanSummary access={access} notice={notice} />
        {section === "stock-overview" && <InsightLinks sections={["runway", "transfers", "expiry", "dead", "recall"]} />}
      </>}
    </ReportPage>
  );
  if (section === "stock-overview") return <QuickReorder>{table}</QuickReorder>;
  return managingExpiry ? <ExpiryManagement title={title}>{table}</ExpiryManagement> : table;
}
