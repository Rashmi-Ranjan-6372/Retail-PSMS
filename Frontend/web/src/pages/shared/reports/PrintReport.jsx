import { useEffect, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Heading, Text } from "../../../components/common";
import { money } from "./metrics.js";

export default function PrintReport({
  title,
  report,
  filters,
  stats,
  rows,
  settings,
  refreshed,
}) {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
  if (!printing) return null;
  const fields = Object.keys(report.columns).filter((key) => key !== "actions");
  return createPortal(
    <section className="platform-print">
      <style>{`
        .platform-print { display: none }
        @media print {
          body > #root { display: none !important }
          .platform-print { display: block; color: black; background: white; font-size: 10pt }
          .platform-print table { width: 100%; margin-top: 1rem; border-collapse: collapse }
          .platform-print tr { break-inside: avoid }
          .platform-print :is(th, td) { padding: 5pt; border-bottom: 1px solid #aaa; text-align: left; overflow-wrap: anywhere }
        }
      `}</style>
      <Heading>{title}</Heading>
      <Text>{report.subtitle}</Text>
      <Text>Last refreshed {refreshed.toLocaleString()}</Text>
      {settings && (
        <Text>
          {settings.language} · {settings.timezone}
        </Text>
      )}
      <Text>
        {Object.entries(filters)
          .filter(([, value]) => value)
          .map(([field, value]) => field + " · " + value)
          .join(" / ")}
      </Text>
      <Text>
        {stats.map(([key, value]) => key + " · " + value).join(" / ")}
      </Text>
      <table>
        <thead>
          <tr>
            {fields.map((field) => (
              <th key={field}>{report.columns[field]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {fields.map((field) => (
                <td key={field}>
                  {row[field] != null &&
                  (field === "amount" || report.currency?.includes(field))
                    ? money(row[field])
                    : (row[field] ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>,
    document.body,
  );
}
