import { supportMenu } from "../support/menu";
import adminSidebar, {
  inventoryMenu,
  purchaseMenu,
  salesMenu,
  reportMenu,
} from "./adminSidebar";
import { settingsMenu, backupMenu, backups } from "../settings/menu";
import { userMenu, retailerAuditMenu } from "../user-management/menu";
import { catalog } from "../masters/catalog";
import { retailerPages } from "./retailerPages";

import {
  FaTachometerAlt,
  FaBoxes,
  FaCapsules,
  FaTruck,
  FaUserFriends,
  FaWarehouse,
  FaFileInvoiceDollar,
  FaChartBar,
  FaMapMarkedAlt,
  FaUsers,
  FaShieldAlt,
  FaCog,
  FaPercentage,
} from "react-icons/fa";

const masterIcons = {
  products: FaCapsules,
  categories: FaBoxes,
  suppliers: FaTruck,
  customers: FaUserFriends,
  "sales-offers": FaPercentage,
};

export const masterMenu = Object.entries(catalog).map(([id, section]) => ({
  id,
  label: section.title,
  icon: masterIcons[id],
  path: "/masters/" + id,
}));

const retailerReports = reportMenu;
const expenses = adminSidebar.find((item) => item.id === "expenses");
export const expenseMenu = expenses.children
  .filter((item) =>
    [
      "expenses-dashboard",
      "expenses-list",
      "expense-approvals",
      "expense-categories",
      "expense-payments",
      "recurring-expenses",
    ].includes(item.id),
  )
  .map((item) => ({
    ...item,
    label:
      {
        "expenses-dashboard": "Expense Overview",
        "expenses-list": "All Expenses",
        "expense-payments": "Expense Payments",
      }[item.id] || item.label,
  }));

const superAdminSidebar = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: FaTachometerAlt,
    path: "/dashboard",
  },

  // ===========================
  // Masters
  // ===========================

  {
    id: "masters",
    label: "Masters",
    icon: FaBoxes,
    children: masterMenu,
  },

  // ===========================
  // Inventory
  // ===========================

  {
    id: "inventory",
    label: "Inventory",
    icon: FaWarehouse,
    children: inventoryMenu,
  },

  // ===========================
  // Purchases
  // ===========================

  {
    id: "purchases",
    label: "Purchases",
    icon: FaTruck,
    children: purchaseMenu,
  },

  // ===========================
  // Sales
  // ===========================

  {
    id: "sales",
    label: "Sales",
    icon: FaFileInvoiceDollar,
    children: salesMenu,
  },

  // ===========================
  // Reports
  // ===========================

  { ...expenses, children: expenseMenu },
  {
    id: "reports",
    label: "Reports",
    icon: FaChartBar,
    children: retailerReports,
  },

  // ===========================
  // Branch Management
  // ===========================

  {
    id: "branches",
    label: "Branch Management",
    icon: FaMapMarkedAlt,
    children: [
      {
        id: "branch-list",
        ...retailerPages.branches,
      },
    ],
  },
  // ===========================
  // User Management
  // ===========================

  {
    id: "users",
    label: "User Management",
    icon: FaUsers,
    children: userMenu.filter((item) => item.id === "users-list"),
  },
  {
    id: "audit-security",
    label: "Audit & Security",
    icon: FaShieldAlt,
    children: retailerAuditMenu,
  },

  // ===========================
  // Backups
  // ===========================

  backups,

  // ===========================
  // Settings
  // ===========================

  {
    id: "settings",
    label: "Settings",
    icon: FaCog,
    children: settingsMenu,
  },
  adminSidebar.find((item) => item.id === "subscriptions"),
  adminSidebar.find((item) => item.id === "notifications"),
  supportMenu,
];

// Keep planned modules visible without routing their links to the login fallback.
const available = new Set([
  "/dashboard",
  "/subscriptions/mine",
  "/notifications/snoozed",
  "/account/notifications",
  ...[
    ...supportMenu.children,
    ...expenseMenu,
    ...settingsMenu,
    ...backupMenu,
    ...userMenu,
    ...masterMenu,
    ...inventoryMenu,
    ...purchaseMenu,
    ...salesMenu,
    ...retailerReports,
    ...Object.values(retailerPages),
  ].map((page) => page.path),
]);
function markAvailability(item) {
  if (item.children)
    return { ...item, children: item.children.map(markAvailability) };
  return { ...item, disabled: !available.has(item.path) };
}

export default superAdminSidebar.map(markAvailability);
