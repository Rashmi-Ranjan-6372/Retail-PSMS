import { useCreateAction } from "../../../components/common/workspace/actions";
import DownloadButton from "../../../components/common/buttons/DownloadButton";
import { useState } from "react";
import { Alert, Flex, IconButton, Menu, MenuButton, MenuItem, MenuList, Portal, Stack, Text } from "@chakra-ui/react";
import { FaBan, FaCheck, FaCreditCard, FaEllipsisV, FaPlus, FaStopCircle } from "react-icons/fa";
import { colors } from "../../../styles/common/colors";
import navbarStyles from "../../../styles/components/layout/navbar";
import { tableActionButton } from "../../../styles/components/buttons/iconButton";
import useAuth from "../../../hooks/useAuth";
import { ROLES } from "../../../config/roles";
import api from "../../../api/api";
import { ENDPOINTS as E } from "../../../api/endpoints";
import { AccentButton, DashboardPanel, PanelRow } from "../../../components/common";
import { localDay } from "../../../utils/reporting";
import ReportPage from "../../shared/reports/ReportPage";
import { label, money } from "../../shared/reports/metrics";
import { ExpenseForm } from "./ExpenseForm";

function ExpenseTitle({ row }) {
  if (!row.bill) return row.title;
  async function download() {
    const { data } = await api.get(E.EXPENSE_BILL(row.bill), { responseType: "blob" });
    const link = document.createElement("a");
    link.download = row.bill;
    link.href = URL.createObjectURL(data);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return <Flex align="center" gap={1}>
    <Text>{row.title}</Text>
    <DownloadButton label={"Download expense bill " + (row.expense_number || row.title)} onDownload={download} />
  </Flex>;
}

function RowActions({ row, disabled, onSaved }) {
  const [dialog, open] = useState(null);
  const actions = row.available_actions || [];
  const items = [
    { mode: "approve", action: "Approve", icon: FaCheck },
    { mode: "pay", action: "Record payment", icon: FaCreditCard },
    { mode: "cancel", action: "Cancel expense", icon: FaBan, danger: true },
  ].filter(item => actions.includes(item.mode));
  if (row.status === "Active" && row.frequency) {
    items.push({ mode: "stop", action: "Stop schedule", icon: FaStopCircle, danger: true });
  }
  if (!items.length) return "—";

  return <>
    <Menu placement="bottom-end">
      <MenuButton as={IconButton} icon={<FaEllipsisV />}
        aria-label={`Actions for ${row.title || row.expense_number || "expense"}`}
        sx={{ ...tableActionButton, color: colors.textSecondary }} />
      <Portal>
        <MenuList sx={{ ...navbarStyles.menuList, minW: "190px", p: 2 }} zIndex="dropdown">
          {items.map(({ action, mode, icon: Icon, danger }) => (
            <MenuItem key={mode} icon={<Icon />} sx={navbarStyles.menuItem}
              color={danger ? colors.textDanger : colors.textPrimary}
              isDisabled={disabled} onClick={() => open({ action, mode })}>
              {action}
            </MenuItem>
          ))}
        </MenuList>
      </Portal>
    </Menu>
    {dialog && <ExpenseForm report={dialog} row={row} onSaved={onSaved} close={() => open(null)} />}
  </>;
}

function AddAction({ report, disabled, onSaved }) {
  const [open, setOpen] = useState(false);
  useCreateAction(disabled, setOpen);
  return <>
    <AccentButton leftIcon={<FaPlus />} isDisabled={disabled} onClick={() => setOpen(true)}>{report.action}</AccentButton>
    {open && <ExpenseForm report={report} onSaved={onSaved} close={() => setOpen(false)} />}
  </>;
}

const sum = (rows, key) => money(rows.reduce((n, row) => n + Math.round(Number(row[key]) * 100), 0) / 100);
const posted = row => ["Approved", "Paid", "Partially Paid"].includes(row.status);
const expenseColumns = {
  date: "Expense date", title: "Expense", branch_name: "Branch", category_name: "Category",
  amount: "Total", status: "Status", remaining_amount: "Balance",
};
const listColumns = { ...expenseColumns, expense_number: "Reference", notes: "Notes" };

const common = {
  endpoint: E.EXPENSES, action: "Add expense", filename: "expenses",
  subtitle: "Approved costs count on the expense date. Paying an expense does not deduct it again.",
  currency: ["amount", "paid_amount", "remaining_amount"],
  columns: { ...expenseColumns, actions: "Actions" },
  cells: { title: ExpenseTitle, actions: RowActions },
  stats(rows) {
    const costs = rows.filter(posted);
    return [["Posted expenses", costs.length], ["Operating costs", sum(costs, "amount")],
      ["Paid", sum(costs, "paid_amount")], ["Payable", sum(costs, "remaining_amount")]];
  },
};
const pages = {
  "expenses-dashboard": { ...common, overview: true },
  "expenses-list": { ...common, columns: { ...listColumns, actions: "Actions" } },
  "expense-approvals": {
    ...common, approvals: true, filename: "expense-requests",
    subtitle: "Review pending requests from all branches. Use the three-dot menu to approve or cancel.",
    columns: { date: "Expense date", branch_name: "Branch", title: "Expense", amount: "Requested",
      category_name: "Category", notes: "Notes", expense_number: "Reference", actions: "Actions" },
    stats: rows => [["Pending requests", rows.length], ["Requested amount", sum(rows, "amount")]],
  },
  "expense-payments": { ...common, payments: true, filename: "expense-payments",
    subtitle: "Select Record payment to settle an approved expense in full.",
    columns: { date: "Payment or expense date", title: "Expense", branch_name: "Branch", status: "Status",
      paid_amount: "Paid", remaining_amount: "Balance", method: "Method", payment_reference: "Reference", actions: "Actions" } },
  "expense-categories": { endpoint: E.EXPENSE_CATEGORIES, mode: "category", filename: "expense-categories",
    action: "Add category", subtitle: "Organize operating costs across branches.",
    columns: { name: "Category", status: "Status" },
    stats: rows => [["Categories", rows.length], ["Active", rows.filter(row => row.is_active).length]] },
  "recurring-expenses": { ...common, endpoint: E.RECURRING_EXPENSES, filename: "recurring-expenses", mode: "recurring",
    action: "Add schedule", subtitle: "Recurring costs post automatically as approved expenses. Record payments separately.",
    columns: { date: "Next expense", title: "Expense", branch_name: "Branch", category_name: "Category",
      frequency: "Frequency", amount: "Amount", status: "Status", actions: "Actions" },
    stats: rows => [["Schedules", rows.length], ["Active", rows.filter(row => row.is_active).length]] },
};

function displayStatus(row, report) {
  if (row.status) return label(row.status);
  if (row.is_active) return "Active";
  if (report.mode === "category") return "Inactive";
  return "Stopped";
}

function displayDate(row, report) {
  if (report.mode === "recurring") {
    return row.is_active ? row.next_run_date : null;
  }
  if (report.payments && row.paid_at) return localDay(row.paid_at);
  return row.expense_date;
}

async function loadExpenses(report, signal) {
  const [response, access] = await Promise.all([
    api.get(report.endpoint, { signal, params: report.approvals ? { status: "pending_approval" } : undefined }),
    api.get(E.INVENTORY_ACCESS, { signal }).catch(() => null),
  ]);

  let notice = "Could not verify subscription.";
  if (access && Object.hasOwn(access.data, "write_error")) {
    notice = access.data.write_error;
  }

  const rows = [];
  const branches = new Map();
  for (const item of response.data.data) {
    const row = {
      ...item,
      amount: Number(item.total_amount ?? item.amount ?? 0),
      status: displayStatus(item, report),
      date: displayDate(item, report),
      method: item.paid_at ? label(item.payment_method) : "—",
    };
    if (report.payments && !posted(row)) continue;
    rows.push(row);
    if (row.branch) {
      branches.set(row.branch, { id: row.branch, name: row.branch_name });
    }
  }

  return {
    rows,
    refreshed: new Date(),
    actionDisabled: Boolean(notice),
    notice,
    branches: branches.size ? Array.from(branches.values()) : undefined,
  };
}

function Breakdown({ rows }) {
  const totals = new Map();
  for (const row of rows.filter(posted)) {
    totals.set(row.category_name, (totals.get(row.category_name) || 0) + Math.round(row.amount * 100));
  }
  return <DashboardPanel title="Operating costs by category">
    <Stack>
      {!totals.size && <Text>No posted expenses in this selection.</Text>}
      {[...totals].sort((a, b) => b[1] - a[1]).map(([name, amount]) =>
        <PanelRow key={name} label={name} value={money(amount / 100)} />)}
    </Stack>
  </DashboardPanel>;
}

const branchRequests = {
  ...pages["expenses-list"], action: "Request expense",
  columns: { ...listColumns, cancellation_reason: "Cancellation reason", actions: "Actions" },
  subtitle: "Submit expenses for your branch and track the retailer owner’s decision.",
};

export default function Expenses({ section, title }) {
  const { role } = useAuth();
  const report = role === ROLES.ADMIN && section === "expenses-list" ? branchRequests : pages[section];
  return <ReportPage key={section} report={report} title={title} loadReport={loadExpenses}
    Action={report.payments || report.approvals ? undefined : AddAction} fallback="/dashboard">
    {({ notice, matches }) => <Stack mb={4}>
      {notice && <Alert status="info">{notice}</Alert>}
      {report.overview && <Breakdown rows={matches} />}
    </Stack>}
  </ReportPage>;
}
