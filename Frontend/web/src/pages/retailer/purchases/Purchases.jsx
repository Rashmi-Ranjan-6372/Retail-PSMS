import { Box, Stack, Text } from "@chakra-ui/react";
import { colors } from "../../../styles/common/colors";
import InsightLinks from "../../shared/insights/InsightLinks";
import { useNavigate, useParams } from "react-router-dom";
import ReportPage from "../../shared/reports/ReportPage";
import { loadInventory } from "../inventory/inventoryApi";
import PlanSummary from "../inventory/PlanSummary";
import { itemDetails, purchases } from "./catalog";
import PurchaseAction, { PurchaseForm } from "./PurchaseAction";

function PurchaseItems({ row }) {
  if (!row.items?.length) return "—";
  return (
    <Stack spacing={2} overflowWrap="anywhere">
      {row.items.map((item, index) => (
        <Box key={item.id ?? index}>
          <Text fontWeight="semibold" color={colors.textPrimary}>{item.product_name}</Text>
          <Text fontSize="xs" color={colors.textLight}>{itemDetails(item)}</Text>
        </Box>
      ))}
    </Stack>
  );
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
