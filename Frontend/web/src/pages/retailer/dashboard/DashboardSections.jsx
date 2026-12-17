import { useNavigate } from "react-router-dom";
import { ExpenseForm } from "../expenses/ExpenseForm";
import { useState } from "react";
import { Box, Flex, Heading, SimpleGrid } from "@chakra-ui/react";
import {
  FaFileInvoice,
  FaShoppingCart,
  FaReceipt,
  FaWallet,
  FaUndo,
  FaTruck,
  FaMoneyBillWave,
} from "react-icons/fa";
import {
  DashboardPanel,
  PanelLink,
  QuickActions,
  Text,
} from "../../../components/common";
import { spacing } from "../../../styles/common/spacing";
import { money } from "../../shared/reports/metrics";
import sidebar from "../navigation/superAdminSidebar";
import { retailerPages } from "../navigation/retailerPages";
import { Entry as SaleForm } from "../sales/SalesAction";
import { salesPages } from "../sales/catalog";
import { PurchaseForm } from "../purchases/PurchaseAction";
import { purchases } from "../purchases/catalog";

const actions = [
  [SaleForm, salesPages["sales-list"], FaFileInvoice, "teal"],
  [PurchaseForm, purchases["purchases-list"], FaShoppingCart, "violet"],
  [ExpenseForm, { action: "Add expense" }, FaMoneyBillWave, "amber"],
  [SaleForm, salesPages.receipts, FaReceipt, "green"],
  [PurchaseForm, purchases["purchase-payments"], FaWallet, "blue"],
  [SaleForm, salesPages["sales-returns"], FaUndo, "rose"],
  [PurchaseForm, purchases["purchase-returns"], FaTruck, "amber"],
];

export function BillingActions({ disabled, onSaved, branch }) {
  const navigate = useNavigate();
  const [active, setActive] = useState(null);
  const [Form, report] = active || [];
  return (
    <>
      <QuickActions
        area="actions"
        actions={actions.map((action) => ({
          label: action[1].action,
          icon: action[2],
          tone: action[3],
          disabled,
          onClick: () => action[1] === salesPages["sales-list"]
            ? navigate("/sales/new", { state: { fromDashboard: true, branch } })
            : setActive(action),
        }))}
      />
      {Form && (
        <Form
          branchId={branch}
          report={report}
          close={() => setActive(null)}
          onSaved={onSaved}
        />
      )}
    </>
  );
}

const groups = sidebar.filter((group) => group.children);
const selected = {
  masters: ["/masters/products", "/masters/customers", "/masters/suppliers"],
  inventory: [
    "/inventory/overview",
    "/inventory/batches",
    "/inventory/adjustments",
  ],
  reports: ["/reports/sales", "/reports/purchases", "/reports/profit-loss"],
};
const usage = (count, limit) =>
  limit ? count + " of " + limit : String(count);

export function DashboardSections({ data, access, unread }) {
  const info = data?.sections;
  const today = data?.billing?.at(-1);
  const summaries = {
    masters: [
      access &&
        "Retailer products · " + usage(access.products, access.max_products),
      info && "Active customers · " + info.customers,
    ]
      .filter(Boolean)
      .join(" · "),
    inventory:
      today &&
      data.available_units.toLocaleString("en-IN") +
        " available · Expiring batches (30 days) · " +
        data.expiring_count,
    purchases: today && money(data.purchases_today) + " posted today",
    sales:
      today &&
      "Invoices today · " + today.invoices + " · " + money(today.amount),
    expenses: today && "Approved today · " + money(data.expenses_today),
    reports:
      today &&
      money(data.billing.reduce((sum, row) => sum + Number(row.amount), 0)) +
        " billed over 7 days",
    branches:
      access &&
      "Retailer branches · " + usage(access.branches, access.max_branches),
    users: info && "Active users · " + info.active_users,
    backup:
      info &&
      (info.last_backup
        ? "Retailer backup · " +
          new Date(info.last_backup).toLocaleString("en-IN", {
            dateStyle: "medium",
            timeStyle: "short",
          })
        : "No successful backup recorded"),
    settings:
      info &&
      (info.financial_year
        ? "Financial year · " + info.financial_year
        : "No active retailer financial year"),
  };
  return (
    <Box as="section">
      <Flex align="center" justify="space-between" gap={2} mb={3} wrap="wrap">
        <Heading as="h2" size="md">
          All sections
        </Heading>
        <PanelLink to={retailerPages.notifications.path}>
          Notifications ({unread} unread)
        </PanelLink>
      </Flex>
      <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} gap={spacing.lg}>
        {groups.map((group, index) => (
          <DashboardPanel
            key={group.id}
            title={group.label}
            icon={group.icon}
            tone={
              ["teal", "violet", "blue", "green", "amber", "rose"][index % 6]
            }
          >
            <Text fontSize="sm" my={2}>
              {summaries[group.id] || "Summary unavailable"}
            </Text>
            <Flex wrap="wrap" columnGap={4} rowGap={2}>
              {group.children
                .filter(
                  (item) =>
                    !item.disabled &&
                    (!selected[group.id] ||
                      selected[group.id].includes(item.path)),
                )
                .map((item) => (
                  <PanelLink key={item.path} to={item.path}>
                    {item.label}
                  </PanelLink>
                ))}
            </Flex>
          </DashboardPanel>
        ))}
      </SimpleGrid>
    </Box>
  );
}
