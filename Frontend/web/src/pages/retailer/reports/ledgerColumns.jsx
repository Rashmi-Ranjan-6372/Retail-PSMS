import { Text } from "@chakra-ui/react";
import StatusBadge from "../../../components/common/badges/StatusBadge";
import { tableDate } from "../../../components/common/table/presentation";
import { colors } from "../../../styles/common/colors";
import { money } from "../../shared/reports/metrics";

function amount(value, color) {
  return <Text as="span" whiteSpace="nowrap" fontWeight="semibold" color={color}>
    {value == null ? "—" : money(value)}
  </Text>;
}

export function ledgerColumns(report) {
  const { entity, columns } = report;
  const reference = entity === "customer" ? "invoice_no" : "transaction_no";
  const fields = [entity, reference, "date", ...Object.keys(columns).filter(
    key => ![entity, reference, "date"].includes(key)
  )];
  return fields.map(accessor => {
    const field = { accessor, Header: columns[accessor] };
    if (accessor === reference) return {
      ...field, secondaryOf: entity,
      Cell: row => <Text as="span" fontFamily="mono" fontSize="xs" color={colors.textLight}>
        {row[accessor] || "—"}
      </Text>,
    };
    if (accessor === entity) return {
      ...field, Cell: row => <Text fontWeight="semibold" color={colors.textPrimary}>
        {row[entity] || "—"}
      </Text>,
    };
    if (accessor === "date") return {
      ...field, Header: "Date",
      Cell: row => <Text as="time" dateTime={row.date} whiteSpace="nowrap">{tableDate(row.date) || "—"}</Text>,
    };
    if (accessor === "status") return {
      ...field, align: "center",
      Cell: row => <StatusBadge status={report.statusColors[row.status] ?? "info"}>{row.status}</StatusBadge>,
    };
    if (report.currency.includes(accessor)) return {
      ...field, Header: field.Header === "Transaction amount" ? "Amount" : field.Header, align: "right",
      Cell: row => {
        let color = colors.textPrimary;
        if (accessor === "paid_amount" && row[accessor] > 0) color = "var(--app-text-success, #15803D)";
        if (accessor === "due_amount") color = row[accessor] > 0 ? colors.textWarningDark : colors.textLight;
        return amount(row[accessor], color);
      },
    };
    return field;
  });
}
