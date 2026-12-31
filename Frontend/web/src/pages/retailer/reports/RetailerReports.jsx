import { ledgerColumns } from "./ledgerColumns";
import { LedgerChart, LedgerSummary } from "./Ledger";
import { readCollection } from "../../../api/collection.js";
import { useSearchParams } from "react-router-dom";
import FinancialPeriod from "./FinancialPeriod";
import { useCallback, useEffect, useState } from "react";
import { Box, Button } from "@chakra-ui/react";
import api from "../../../api/api";
import SearchableSelect from "../../../components/common/inputs/SearchableSelect";
import { Alert, Text } from "../../../components/common";
import ReportPage from "../../shared/reports/ReportPage";
import { label } from "../../shared/reports/metrics";
import { list } from "../masters/masterApi";
import { reports, reportRows } from "./catalog";

const ledgerReports = Object.fromEntries(
  Object.entries(reports).filter(([, report]) => report.entity).map(([key, report]) =>
    [key, { ...report, tableColumns: ledgerColumns(report) }]
  )
);

async function loadReport(report, signal, selection, year) {
  const params = report.entity && selection ? { [report.entity]: selection } : {};
  let summary;
  if (year) {
    const response = await api.get("/reports/financial-year/", { signal, params: { financial_year: year } });
    summary = response.data.data;
    params.financial_year = summary.selected ?? "all";
  }
  const payload = report.overall
    ? (await api.get(report.endpoint, { signal, params })).data.data
    : await readCollection(api, report.endpoint, signal, params);
  const rows = reportRows(report, payload);
  const branches =
    report.filename === "expenses"
      ? Array.from(
          new Map(
            rows
              .filter((r) => r.branch)
              .map((r) => [r.branch, { id: r.branch, name: r.branch_name }]),
          ).values(),
        )
      : undefined;
  return { rows, branches, summary, refreshed: new Date() };
}

function useLedgerOptions(entity) {
  const [options, setOptions] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!entity) return;
    const controller = new AbortController();
    list(entity + "s", null, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setOptions(rows);
      })
      .catch(() => {
        if (!controller.signal.aborted) setOptions(false);
      });
    return () => controller.abort();
  }, [entity, attempt]);

  function retry() {
    setOptions(null);
    setAttempt((n) => n + 1);
  }
  return { options, retry };
}

function LedgerPicker({ entity, allowAll, value, onChange, options, retry }) {
  if (options === false)
    return (
      <Alert status="error">
        Could not load {entity}s.
        <Button size="sm" ml={3} onClick={retry}>
          Retry
        </Button>
      </Alert>
    );
  const choices = (options || []).map(row => {
    const id = String(row.customer?.id ?? row.id);
    const detail = row.mobile || row.phone || row.strength;
    return { value: id, label: [row.name, detail, "#" + id].filter(Boolean).join(" · ") };
  });
  if (allowAll) choices.unshift({ value: "", label: "All " + entity + "s" });
  const hint = entity === "product" ? "strength" : "phone";
  return (
    <Box flex="1" minW={0} w="full">
      <SearchableSelect label={label(entity)} value={value} options={choices} onChange={onChange}
        disabled={!options?.length && !(allowAll && value)}
        placeholder={`Search by name, ${hint} or ID`} />
      {options?.length === 0 && <Text>No {entity}s available.</Text>}
    </Box>
  );
}

export default function RetailerReports(props) {
  return <RetailerReport key={props.section} {...props} />;
}

function RetailerReport({ section, title }) {
  const [params, setParams] = useSearchParams();
  const report = ledgerReports[section] ?? reports[section];
  const liveStock = ["stock", "low-stock", "expiry"].includes(section);
  const year = liveStock ? null : params.get("financial_year") || "default";
  const loadPeriod = useCallback((definition, signal, account) =>
    loadReport(definition, signal, account, year), [year]);
  function changeFilter(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }
  const selection = report.entity ? params.get(report.entity) || "" : "";
  function setSelection(value) {
    changeFilter(report.entity, value);
  }
  const ledger = useLedgerOptions(report.entity);
  const picker = report.entity && (
    <LedgerPicker {...ledger} entity={report.entity} allowAll={report.allowAll}
      value={selection} onChange={setSelection} />
  );
  return (
    <ReportPage
      Summary={report.entity ? LedgerSummary : undefined}
      Chart={report.entity ? LedgerChart : undefined}
      report={report}
      title={title}
      key={year}
      loadReport={loadPeriod}
      selection={selection}
    >
      {({ summary, failed }) => (
        <>
          {summary && (
            <FinancialPeriod picker={picker} summary={summary} onChange={value => changeFilter("financial_year", value)} />
          )}
          {failed && !summary && year && year !== "default" && (
            <Button onClick={() => changeFilter("financial_year", "")}>Use default year</Button>
          )}
          {!summary && picker}
        </>
      )}
    </ReportPage>
  );
}
