import InsightLinks from "../../shared/insights/InsightLinks";
import { damageColumns } from "./expiryColumns";
import ExpiryManagement from "./ExpiryManagement";
import PurchaseAction from "../purchases/PurchaseAction";
import { purchases } from "../purchases/catalog";
import { Availability } from "./QuickReorder";
import { BatchExpiry, AvailableUnits, BatchNumbers, StockAlerts, StockSummary, StockResults, AvailabilityChart } from "./StockOverview";
import { FiActivity, FiCalendar, FiRepeat, FiSearch, FiTrendingDown } from "react-icons/fi";
import PlanSummary from "./PlanSummary";
import ReportPage from "../../shared/reports/ReportPage";
import { inventory } from "./catalog";
import { loadInventory } from "./inventoryApi";
import InventoryAction from "./InventoryAction";

const pages = Object.fromEntries(Object.entries(inventory).map(([section, config]) =>
  [section, {
    ...config,
    filename: section,
    cells: section === "stock-overview" ? {
      status: Availability, batch_no: BatchNumbers, available_qty: AvailableUnits,
    } : section === "stock-batches" ? { date: BatchExpiry, available_qty: AvailableUnits } : config.cells,
    tableColumns: section === "expiry-damages" ? damageColumns : undefined,
  }]
));

const stockInReport = { ...purchases["purchases-list"], action: "Stock In" };
const stockLayout = {
  ContentWrapper: StockAlerts, Summary: StockSummary, Chart: AvailabilityChart, Results: StockResults,
};
const insightIcons = {
  runway: FiActivity, transfers: FiRepeat, expiry: FiCalendar, dead: FiTrendingDown, recall: FiSearch,
};

function StockInAction({ onSaved, disabled }) {
  return <PurchaseAction report={stockInReport} onSaved={onSaved} disabled={disabled} />;
}

export default function Inventory({ section, title }) {

  const report = pages[section];
  const managingExpiry = section === "expiry-damages";
  const table = (
    <ReportPage title={managingExpiry ? "Damaged Stock" : title} embedded={managingExpiry} report={report} loadReport={loadInventory}
      {...(section === "stock-overview" ? stockLayout : {})}
      Action={section === "stock-overview" ? StockInAction : report.action ? InventoryAction : undefined}
      fallback={section === "stock-overview" ? "/dashboard" : "/inventory/overview"}>
      {({ access, notice }) => <>
        <PlanSummary access={access} notice={notice} />
        {section === "stock-overview" && <InsightLinks sections={Object.keys(insightIcons)} icons={insightIcons} />}
      </>}
    </ReportPage>
  );
  return managingExpiry ? <ExpiryManagement title={title}>{table}</ExpiryManagement> : table;
}
