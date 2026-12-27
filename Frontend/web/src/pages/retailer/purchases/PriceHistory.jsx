import { useEffect, useState } from "react";
import { Box, Text } from "@chakra-ui/react";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { money } from "../../shared/reports/metrics";
import { purchaseTotal } from "./catalog";

export default function PriceHistory({ line, branch, supplier }) {
  const [rows, setRows] = useState(null);
  const product = line.product;
  useEffect(() => {
    const controller = new AbortController();
    const params = { section: "prices", branch, product };
    api.get(ENDPOINTS.INSIGHTS, { params, signal: controller.signal })
      .then(({ data }) => setRows(data.rows))
      .catch(() => { if (!controller.signal.aborted) setRows(false); });
    return () => controller.abort();
  }, [branch, product]);

  if (rows === null) return <Text fontSize="sm">Checking past prices…</Text>;
  if (!rows) return <Text fontSize="sm">Price history unavailable.</Text>;
  const loose = line.loose_sale_allowed === "true";
  const size = loose ? Number(line.units_per_pack) : 1;
  const matches = rows.filter(row => row.loose === loose && row.size === size);
  const previous = matches.find(row => String(row.supplier_id) === supplier) || matches[0];
  if (!previous) return <Text fontSize="sm">No earlier purchases for this pack size.</Text>;
  const current = purchaseTotal([{ ...line, qty: 1 }]);
  const difference = Math.round((current - Number(previous.pack_cost)) * 100) / 100;
  return <Box fontSize="sm">
    <Text fontWeight="semibold">
      Previous net pack cost · {money(previous.pack_cost)} · {previous.supplier} · {previous.date}
    </Text>
    {current > 0 && <Text>
      Now {money(current)} including GST · {difference === 0 ? "Unchanged" :
        money(Math.abs(difference)) + (difference > 0 ? " higher" : " lower")} per pack
    </Text>}
    <details>
      <summary>Price history ({matches.length})</summary>
      {matches.map((row, index) => <Text key={index}>
        {row.date} · {row.supplier} · {row.invoice} · {money(row.pack_cost)}
      </Text>)}
    </details>
  </Box>;
}
