import { tableDate } from "../../../components/common/table/presentation";
import StatusBadge from "../../../components/common/badges/StatusBadge";
import { RefreshButton } from "../../../components/common/buttons/UtilityButtons";
import { useEffect, useState } from "react";
import { Alert, Badge, Box, Button, Flex, SimpleGrid, Spinner, Text } from "@chakra-ui/react";
import { FaBoxOpen, FaChartLine, FaUsers, FaWarehouse } from "react-icons/fa";
import { useParams } from "react-router-dom";
import { DataTable, PageHeader, PageNavigation, Pagination } from "../../../components/common";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { colors } from "../../../styles/common/colors";
import DetailStats from "../../shared/records/DetailStats";
import ContactLink from "../../shared/records/ContactLink";
import { errorText } from "../../shared/records/errorText";
import SettingsPanel from "../../shared/settings/SettingsPanel";
import { retailerPages } from "../navigation/retailerPages";

const tables = {
  stock: { product_name: "Product", batch_no: "Batch", expiry_date: "Expiry", quantity: "Total", available_qty: "Available", reserved_qty: "Reserved", purchase_price: "Unit cost", sale_price: "Sale price" },
  users: { username: "Username", role: "Role", email: "Email", phone: "Phone", is_active: "Status" },
  sales: { invoice_no: "Invoice", created_at: "Created", net_amount: "After discount", paid_amount: "Paid", due_amount: "Due", payment_status: "Payment" },
  returns: { return_no: "Return", invoice_no: "Invoice", created_at: "Created", total_amount: "Returned", refund_amount: "Refunded" },
  expenses: { expense_number: "Reference", title: "Expense", expense_date: "Date", status: "Status", amount: "Amount" },
};
const amounts = new Set(["purchase_price", "sale_price", "net_amount", "paid_amount", "due_amount", "total_amount", "refund_amount", "amount"]);
const dateTime = value => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
const tones = {
  PAID: "success", APPROVED: "success", COMPLETED: "success", UNPAID: "danger",
  PARTIAL: "warning", PARTIALLY_PAID: "warning", PENDING_APPROVAL: "warning",
  REJECTED: "danger", CANCELLED: "inactive",
};
const number = value => Number(value).toLocaleString("en-IN");

function BranchRecords({ url, initial, money, today }) {
  const [records, setRecords] = useState(initial);
  const [query, setQuery] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const { signal } = controller;
    api.get(url, { signal, params: { ...query, records_only: true } }).then(({ data }) => {
      if (!signal.aborted) setRecords(data);
    }).catch(err => {
      if (!signal.aborted) setError(errorText(err));
    }).finally(() => {
      if (!signal.aborted) setQuery(null);
    });
    return () => controller.abort();
  }, [query, url]);

  function load(section, page, page_size = records.page_size) {
    setError("");
    setQuery({ section, page, page_size });
  }

  function cell(row, key) {
    const value = row[key];
    if (value == null || value === "") return "—";
    if (key === "is_active") return <Badge colorScheme={value ? "green" : "orange"}>{value ? "Active" : "Inactive"}</Badge>;
    if (key === "available_qty" && row.expiry_date < today) return 0;
    if (key === "expiry_date" && value < today) return <Badge colorScheme="red">{tableDate(value)} · Expired</Badge>;
    if (key === "expiry_date" || key === "expense_date") return tableDate(value);
    if (amounts.has(key)) return <Text as="span" fontWeight="semibold" whiteSpace="nowrap"
      color={key === "due_amount" && Number(value) > 0 ? colors.textWarningDark : undefined}>{money(value)}</Text>;
    if (key === "created_at") return dateTime(value);
    if (key === "phone" || key === "email") return value ? <ContactLink type={key} value={value} /> : "—";
    if (key === "status" || key === "payment_status") {
      return <StatusBadge status={tones[value.toUpperCase()] ?? "info"}>
        {value.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, letter => letter.toUpperCase())}
      </StatusBadge>;
    }
    if (key === "role") {
      return <Text textTransform="capitalize">{value === "superadmin" ? "Retailer Admin" : value.toLowerCase().replaceAll("_", " ")}</Text>;
    }
    return value;
  }

  const columns = Object.entries(tables[records.section]).map(([accessor, Header]) => ({
    accessor, Header, sortable: false, Cell: row => cell(row, accessor),
    align: amounts.has(accessor) ? "right" : undefined,
    secondaryOf: { batch_no: "product_name", role: "username", phone: "email", invoice_no: "return_no", title: "expense_number" }[accessor],
  }));
  return <Box mt={6}>
    <Flex wrap="wrap" gap={2} mb={4}>
      {Object.keys(tables).map(section => <Button key={section} colorScheme="teal" textTransform="capitalize"
        size="sm" aria-pressed={section === records.section} variant={section === records.section ? "solid" : "outline"}
        onClick={() => load(section, 1)}>{section}</Button>)}
    </Flex>
    {error && <Alert status="error">{error}</Alert>}
    {query ? <Spinner size="sm" /> : <>
      <Text mb={2} fontSize="sm">{records.count} {records.count === 1 ? "record" : "records"}</Text>
      <DataTable responsive paged columns={columns} data={records.rows} emptyMessage="No records for this branch." />
      <Pagination page={records.page} count={records.count} pageSize={records.page_size}
        onChange={(page, size) => load(records.section, page, size)} />
    </>}
  </Box>;
}

function Overview({ data, url }) {
  const { branch, inventory, users, finance, currency, threshold } = data;
  const money = value => currency + " " + Number(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return <>
    <DetailStats stats={[
      { label: "Total stock · units", value: number(inventory.total), icon: FaBoxOpen, color: colors.primary, tint: colors.mintTint },
      { label: "Stock at cost", value: money(inventory.value), icon: FaWarehouse, color: colors.warningDark, tint: colors.amberTint },
      { label: "Assigned users", value: number(users.total), icon: FaUsers, color: colors.violetAccent, tint: colors.violetTint },
      { label: "Net revenue · all time", value: money(finance.revenue), icon: FaChartLine, color: colors.success, tint: colors.successBg },
    ]} />
    <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} spacing={4}>
      <SettingsPanel title="Branch information" result={{ data: branch }}
        status={{ label: branch.is_active ? "Active" : "Inactive", color: branch.is_active ? "green" : "orange" }}
        fields={[
          ["Address", branch.address || "—"],
          ["Phone", branch.phone ? <ContactLink type="phone" value={branch.phone} /> : "—"],
          ["Email", branch.email ? <ContactLink type="email" value={branch.email} /> : "—"],
          ["GSTIN", branch.gst_number || "—"], ["License", branch.license_number || "—"],
          ["Created", dateTime(branch.created_at)], ["Users", users.active + " active · " + (users.total - users.active) + " inactive"],
        ]} />
      <SettingsPanel title="Inventory" result={{ data: inventory }} fields={[
        ["Products in stock", number(inventory.products)], ["Batches in stock", number(data.records.count)],
        ["Available units excluding expired stock", number(inventory.available)], ["Reserved units", number(inventory.reserved)],
        ["Expired units", number(inventory.expired)], ["Units expiring within 30 days", number(inventory.expiring)],
        ["Products with " + threshold + " or fewer available units", number(inventory.low_stock)],
      ]} />
      <SettingsPanel title="Financials · all time" result={{ data: finance }} fields={[
        ["Completed invoices", number(finance.invoices)], ["Sales after discounts", money(finance.sales)],
        ["Completed returns", money(finance.returns)], ["Net revenue after returns", money(finance.revenue)],
        ["Paid on invoices", money(finance.paid)], ["Invoice balance due", money(finance.due)],
        ["Approved and paid expenses", money(finance.expenses)],
      ]} />
    </SimpleGrid>
    <BranchRecords url={url} initial={data.records} money={money} today={data.today} />
  </>;
}

export default function BranchDetails() {
  const { branchId } = useParams();
  const url = ENDPOINTS.BRANCH_OVERVIEW(encodeURIComponent(branchId));
  const [result, setResult] = useState(null);
  const [version, setVersion] = useState(0);
  const current = result?.url === url && result.version === version ? result : null;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api.get(url, { signal }).then(({ data }) => {
      if (!signal.aborted) setResult({ url, version, data });
    }).catch(err => {
      if (!signal.aborted) setResult({ url, version, error: errorText(err) });
    });
    return () => controller.abort();
  }, [url, version]);
  return <Box minW={0}>
    <PageNavigation fallback={retailerPages.branches.path} />
    <PageHeader title={current?.data?.branch.name || "Branch Details"} subtitle={current?.data?.branch.code}>
      <RefreshButton onClick={() => setVersion(v => v + 1)} isDisabled={!current} />
    </PageHeader>
    {!current ? <Spinner /> : current.error ? <Alert status="error">{current.error}</Alert> :
      <Overview data={current.data} url={url} />}
  </Box>;
}
