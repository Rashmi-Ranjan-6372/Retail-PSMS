import { useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { Box, Button } from "@chakra-ui/react";
import api from "../../../api/api";
import { Alert, SelectInput, Text } from "../../../components/common";
import ReportPage from "../../shared/reports/ReportPage";
import { label } from "../../shared/reports/metrics";
import { list } from "../masters/masterApi";
import { reports, reportRows } from "./catalog";

async function loadReport(report, signal, selection) {
  const params = report.entity ? { [report.entity]: selection } : undefined;
  const { data } = await api.get(report.endpoint, { signal, params });
  const rows = reportRows(report, data.data);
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
  return { rows, branches, refreshed: new Date() };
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

function LedgerPicker({ entity, value, onChange, options, retry }) {
  if (options === false)
    return (
      <Alert status="error">
        Could not load {entity}s.
        <Button size="sm" ml={3} onClick={retry}>
          Retry
        </Button>
      </Alert>
    );
  return (
    <Box maxW="md" mb={5}>
      <SelectInput
        label={label(entity)}
        value={value}
        isDisabled={!options?.length}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{options ? "Select a " + entity : "Loading…"}</option>
        {options?.map((row) => {
          const id = row.customer?.id ?? row.id;
          return (
            <option key={row.id} value={id}>
              {row.name} · #{id}
            </option>
          );
        })}
      </SelectInput>
      {options?.length === 0 && <Text>No {entity}s available.</Text>}
    </Box>
  );
}

export default function RetailerReports({ section, title }) {
  const [params, setParams] = useSearchParams();
  const [otherSelection, setOtherSelection] = useState("");
  const customerLedger = section === "customer-ledger";
  const selection = customerLedger
    ? params.get("customer") || ""
    : otherSelection;
  function setSelection(value) {
    if (customerLedger)
      setParams(value ? { customer: value } : {}, { replace: true });
    else setOtherSelection(value);
  }
  const report = reports[section];
  const ledger = useLedgerOptions(report.entity);
  return (
    <ReportPage
      report={report}
      title={title}
      loadReport={loadReport}
      selection={selection}
    >
      {report.entity && (
        <LedgerPicker
          {...ledger}
          entity={report.entity}
          value={selection}
          onChange={setSelection}
        />
      )}
    </ReportPage>
  );
}
