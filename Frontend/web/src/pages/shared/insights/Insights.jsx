import { useEffect, useState } from "react";
import {
  FaBoxes, FaChartLine, FaFileInvoice, FaHeartbeat, FaPrint, FaRupeeSign,
  FaTruck, FaUserFriends, FaWallet,
} from "react-icons/fa";
import { Link, useSearchParams } from "react-router-dom";
import { Flex, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { AccentButton, Alert, BaseButton, SummaryCards, DashboardPanel, PageHeader, RefreshButton, SelectInput, TableLoader, TextInput } from "../../../components/common";
import useAuth from "../../../hooks/useAuth";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { errorText } from "../records/errorText";
import { retail, owner, platformReports } from "./catalog";
import { display, heading } from "./format";
import InsightTable, { Heatmap } from "./InsightTable";
import InsightForm from "./InsightForm";
import "./print.css";

function Summary({ row, date }) {
  const period = date
    ? new Date(date + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "Month to date";
  const stats = keys => keys.filter(key => key in row).map(key => [heading(key), display(key, row[key])]);
  const financials = stats(["sales", "invoices", "expenses", "profit"]);

  return (
    <Stack id="business-summary" spacing={4}>
      <Text fontWeight="semibold">{row.branch} · {period}</Text>
      <SummaryCards
        stats={financials}
        icons={[FaRupeeSign, FaFileInvoice, FaWallet, FaChartLine]}
        columns={{ base: 1, md: financials.length === 3 ? 3 : 2, xl: financials.length }}
        mb={0}
      />
      <Text fontWeight="semibold">Current balances, stock and health</Text>
      <SummaryCards
        stats={stats(["dues", "supplier_dues", "stocked", "health"])}
        icons={[FaUserFriends, FaTruck, FaBoxes, FaHeartbeat]}
        columns={{ base: 1, md: 2, xl: 4 }}
        mb={0}
      />
    </Stack>
  );
}

export default function Insights({ platform = false }) {
  const { role } = useAuth();
  const sections = platform ? platformReports : role === "superadmin" ? { ...retail, ...owner } : retail;
  const [params, setParams] = useSearchParams();
  const key = params.get("section");
  const section = Object.hasOwn(sections, key) ? key : Object.keys(sections)[0];
  const [title, description] = sections[section];
  const [search, setSearch] = useState("");
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const branch = params.get("branch") || "";
  const day = params.get("day") || "";
  const batch = section === "recall" ? search.trim() : "";
  const request = JSON.stringify({ section, branch, day, batch, version });
  const loading = result?.request !== request;
  const rows = result?.rows || [];
  const refresh = () => setVersion(n => n + 1);

  function change(name, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name === "section") setSearch("");
    setParams(next, { replace: true });
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const url = platform ? ENDPOINTS.PLATFORM_HEALTH : ENDPOINTS.INSIGHTS;
    const timer = setTimeout(async () => {
      try {
        const params = { section, branch: branch || undefined, day: day || undefined, batch };
        const { data } = await api.get(url, { params, signal });
        if (!signal.aborted) setResult({ ...data, request });
      } catch (error) {
        if (!signal.aborted) setResult({ request, error: errorText(error) });
      }
    }, batch ? 300 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [request, platform, section, branch, day, batch]);

  const summary = section === "daily" || section === "summary";
  const searchable = !summary && !["heatmap", "goals"].includes(section);
  const filtered = !search || !searchable || section === "recall" ? rows :
    rows.filter(row => Object.values(row).some(v => String(v).toLowerCase().includes(search.toLowerCase())));

  return <Stack spacing={5}>
    <PageHeader mb={0} title={platform ? "Platform health" : "Business insights"}>
      <BaseButton as={Link} to="/dashboard" variant="ghost">Dashboard</BaseButton>
      <RefreshButton loading={loading} onClick={refresh} />
    </PageHeader>
    <SimpleGrid minChildWidth="min(100%, 14rem)" spacing={4}>
      <SelectInput label="Report" value={section} onChange={e => change("section", e.target.value)}>
        {Object.entries(sections).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}
      </SelectInput>
      {!platform && section !== "comparison" && result?.branches?.length > 1 && (
        <SelectInput label="Branch" value={branch || result.branch} onChange={e => change("branch", e.target.value)}>
          {result.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </SelectInput>
      )}
      {section === "daily" && <TextInput label="Business day" type="date" value={day || result?.today || ""}
        max={result?.today} onChange={e => change("day", e.target.value)} />}
      {searchable && <TextInput label={section === "recall" ? "Exact batch number" : "Search"}
        value={search} onChange={e => setSearch(e.target.value)} />}
    </SimpleGrid>
    <DashboardPanel title={title} action={section === "daily" && !loading && !result.error && (
      <AccentButton leftIcon={<FaPrint />} onClick={() => window.print()}>Print summary</AccentButton>
    )}>
      <Stack spacing={5}>
        {section !== "daily" && <Text fontSize="sm">{description}</Text>}
        {loading ? <TableLoader rows={4} /> : result.error ? <Alert status="error">{result.error}</Alert> : <>
          {["lost", "goals"].includes(section) && <InsightForm key={section + result.branch}
            branch={result.branch} section={section} onSaved={refresh} />}
          {summary ? <Summary row={rows[0]} date={section === "daily" && (day || result.today)} /> :
            section === "heatmap" ? <Heatmap rows={rows} /> :
              <InsightTable key={section} rows={filtered} />}
          {["returns", "expiry", "dead", "transfers"].includes(section) && <Flex gap={3} wrap="wrap">
            {["returns", "expiry", "dead"].includes(section) && <BaseButton as={Link} to="/purchase-returns">Purchase returns</BaseButton>}
            {role === "superadmin" && ["transfers", "expiry", "dead"].includes(section) &&
              <BaseButton as={Link} to="/inventory/transfers">Stock transfers</BaseButton>}
          </Flex>}
        </>}
      </Stack>
    </DashboardPanel>
  </Stack>;
}
