import {
  FaTachometerAlt,
  FaBoxes,
  FaCapsules,
  FaIndustry,
  FaTruck,
  FaUserFriends,
  FaWarehouse,
  FaUndo,
  FaMoneyCheckAlt,
  FaFileInvoice,
  FaFileInvoiceDollar,
  FaChartBar,
  FaUsers,
  FaPercentage,
  FaUserCircle,
  FaSignOutAlt,
  FaClipboardList,
  FaExchangeAlt,
  FaExclamationTriangle,
  FaChartLine,
  FaUserClock,
  FaHistory,
  FaUserEdit,
  FaKey,
  FaReceipt,
  FaStore,
  FaWallet,
  FaBell,
  FaEnvelope,
  FaCog,
  FaDatabase,
  FaHeadset,
  FaCreditCard,
  FaShieldAlt,
  FaCalendarAlt,
  FaCheckCircle,
  FaFileAlt,
  FaBuilding,
} from "react-icons/fa";

const adminSidebar = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: FaTachometerAlt,
    path: "/dashboard",
    exact: true,
  },

  {
    id: "masters",
    label: "Masters",
    icon: FaBoxes,
    children: [
      {
        id: "products",
        label: "Products",
        icon: FaCapsules,
        path: "/masters/products",
      },
      {
        id: "categories",
        label: "Categories",
        icon: FaBoxes,
        path: "/masters/categories",
      },
      {
        id: "manufacturers",
        label: "Manufacturers",
        icon: FaIndustry,
        path: "/masters/manufacturers",
      },
      {
        id: "suppliers",
        label: "Suppliers",
        icon: FaTruck,
        path: "/masters/suppliers",
      },
      {
        id: "customers",
        label: "Customers",
        icon: FaUserFriends,
        path: "/masters/customers",
      },
      {
        id: "sales-offers",
        label: "Sales Offers",
        icon: FaPercentage,
        path: "/masters/sales-offers",
      },
    ],
  },

  {
    id: "branches",
    label: "Branch Management",
    icon: FaStore,
    children: [
      {
        id: "branches-list",
        label: "Branches",
        icon: FaBuilding,
        path: "/branches",
      },
      {
        id: "branch-assignments",
        label: "Branch Assignments",
        icon: FaUsers,
        path: "/branches/assignments",
      },
    ],
  },

  {
    id: "inventory",
    label: "Inventory",
    icon: FaWarehouse,
    children: [
      {
        id: "stock-overview",
        label: "Stock Overview",
        icon: FaChartBar,
        path: "/inventory/overview",
      },
      {
        id: "stock-transactions",
        label: "Stock Transactions",
        icon: FaClipboardList,
        path: "/inventory/transactions",
      },
      {
        id: "stock-batches",
        label: "Stock Batches",
        icon: FaBoxes,
        path: "/inventory/batches",
      },
      {
        id: "stock-adjustments",
        label: "Stock Adjustments",
        icon: FaExchangeAlt,
        path: "/inventory/adjustments",
      },
      {
        id: "stock-transfers",
        label: "Stock Transfers",
        icon: FaExchangeAlt,
        path: "/inventory/transfers",
      },
      {
        id: "expiry-damages",
        label: "Expiry & Damages",
        icon: FaExclamationTriangle,
        path: "/inventory/expiry-damages",
      },
    ],
  },

  {
    id: "purchases",
    label: "Purchases",
    icon: FaTruck,
    children: [
      {
        id: "purchases-list",
        label: "Purchases",
        icon: FaFileInvoice,
        path: "/purchases",
      },
      {
        id: "purchase-returns",
        label: "Purchase Returns",
        icon: FaUndo,
        path: "/purchase-returns",
      },
      {
        id: "purchase-payments",
        label: "Purchase Payments",
        icon: FaMoneyCheckAlt,
        path: "/purchase-payments",
      },
    ],
  },

  {
    id: "sales",
    label: "Sales",
    icon: FaFileInvoiceDollar,
    children: [
      {
        id: "sales-list",
        label: "Sales",
        icon: FaReceipt,
        path: "/sales",
      },
      {
        id: "sales-returns",
        label: "Sales Returns",
        icon: FaUndo,
        path: "/sales-returns",
      },
      {
        id: "receipts",
        label: "Receipts",
        icon: FaMoneyCheckAlt,
        path: "/receipts",
      },
    ],
  },

  {
    id: "expenses",
    label: "Expenses",
    icon: FaWallet,
    children: [
      {
        id: "expenses-dashboard",
        label: "Expense Dashboard",
        icon: FaChartBar,
        path: "/expenses/dashboard",
      },
      {
        id: "expenses-list",
        label: "Expenses",
        icon: FaReceipt,
        path: "/expenses",
      },
      {
        id: "expense-categories",
        label: "Expense Categories",
        icon: FaBoxes,
        path: "/expenses/categories",
      },
      {
        id: "expense-vendors",
        label: "Vendors",
        icon: FaTruck,
        path: "/expenses/vendors",
      },
      {
        id: "expense-approvals",
        label: "Approvals",
        icon: FaCheckCircle,
        path: "/expenses/approvals",
      },
      {
        id: "expense-payments",
        label: "Payments",
        icon: FaMoneyCheckAlt,
        path: "/expenses/payments",
      },
      {
        id: "expense-budgets",
        label: "Budgets",
        icon: FaChartLine,
        path: "/expenses/budgets",
      },
      {
        id: "recurring-expenses",
        label: "Recurring Expenses",
        icon: FaCalendarAlt,
        path: "/expenses/recurring",
      },
      {
        id: "reimbursements",
        label: "Reimbursements",
        icon: FaFileInvoice,
        path: "/expenses/reimbursements",
      },
    ],
  },

  {
    id: "reports",
    label: "Reports",
    icon: FaChartBar,
    children: [
      {
        id: "sales-report",
        label: "Sales Reports",
        icon: FaChartLine,
        path: "/reports/sales",
      },
      {
        id: "purchase-report",
        label: "Purchase Reports",
        icon: FaChartLine,
        path: "/reports/purchases",
      },
      {
        id: "stock-report",
        label: "Stock Reports",
        icon: FaWarehouse,
        path: "/reports/stock",
      },
      {
        id: "profit-loss",
        label: "Profit & Loss",
        icon: FaChartBar,
        path: "/reports/profit-loss",
      },
      {
        id: "expiry-report",
        label: "Expiry Reports",
        icon: FaExclamationTriangle,
        path: "/reports/expiry",
      },
      {
        id: "low-stock-report",
        label: "Low Stock Reports",
        icon: FaBoxes,
        path: "/reports/low-stock",
      },
      {
        id: "customer-ledger",
        label: "Customer Ledger",
        icon: FaUserFriends,
        path: "/reports/customer-ledger",
      },
      {
        id: "supplier-ledger",
        label: "Supplier Ledger",
        icon: FaTruck,
        path: "/reports/supplier-ledger",
      },
      {
        id: "product-ledger",
        label: "Product Ledger",
        icon: FaCapsules,
        path: "/reports/product-ledger",
      },
      {
        id: "expense-report",
        label: "Expense Reports",
        icon: FaWallet,
        path: "/reports/expenses",
      },
    ],
  },

  {
    id: "users",
    label: "User Management",
    icon: FaUsers,
    children: [
      {
        id: "users-list",
        label: "Users",
        icon: FaUsers,
        path: "/users",
      },
      {
        id: "roles-permissions",
        label: "Roles & Permissions",
        icon: FaShieldAlt,
        path: "/users/roles",
      },
      {
        id: "user-sessions",
        label: "User Sessions",
        icon: FaUserClock,
        path: "/users/sessions",
      },
      {
        id: "login-logs",
        label: "Login Logs",
        icon: FaHistory,
        path: "/users/login-logs",
      },
      {
        id: "audit-logs",
        label: "Audit Logs",
        icon: FaClipboardList,
        path: "/users/audit-logs",
      },
    ],
  },

  {
    id: "subscriptions",
    label: "Subscriptions",
    icon: FaCreditCard,
    children: [
      {
        id: "subscription-plans",
        label: "Subscription Plans",
        icon: FaFileAlt,
        path: "/subscriptions/plans",
      },
      {
        id: "retailer-subscriptions",
        label: "Retailer Subscriptions",
        icon: FaStore,
        path: "/subscriptions/retailers",
      },
      {
        id: "subscription-payments",
        label: "Subscription Payments",
        icon: FaMoneyCheckAlt,
        path: "/subscriptions/payments",
      },
    ],
  },

  {
    id: "notifications",
    label: "Notifications",
    icon: FaBell,
    children: [
      {
        id: "notifications-list",
        label: "Notifications",
        icon: FaBell,
        path: "/notifications",
      },
      {
        id: "notification-templates",
        label: "Notification Templates",
        icon: FaFileAlt,
        path: "/notifications/templates",
      },
    ],
  },

  {
    id: "communication",
    label: "Communication",
    icon: FaEnvelope,
    children: [
      {
        id: "platform-email",
        label: "Platform Email Configuration",
        icon: FaEnvelope,
        path: "/email-config/platform",
      },
      {
        id: "retailer-email",
        label: "Retailer Email Configuration",
        icon: FaStore,
        path: "/email-config/retailers",
      },
    ],
  },

  {
    id: "system",
    label: "System",
    icon: FaCog,
    children: [
      {
        id: "general-settings",
        label: "General Settings",
        icon: FaCog,
        path: "/settings",
      },
      {
        id: "backup-management",
        label: "Backup Management",
        icon: FaDatabase,
        path: "/backups",
      },
      {
        id: "support",
        label: "Support",
        icon: FaHeadset,
        path: "/support",
      },
    ],
  },

  {
    id: "account",
    label: "Account",
    icon: FaUserCircle,
    children: [
      {
        id: "profile",
        label: "Profile",
        icon: FaUserEdit,
        path: "/account/profile",
      },
      {
        id: "change-password",
        label: "Change Password",
        icon: FaKey,
        path: "/account/change-password",
      },
      {
        id: "logout",
        label: "Logout",
        icon: FaSignOutAlt,
        action: "logout",
      },
    ],
  },
];

export default adminSidebar;
