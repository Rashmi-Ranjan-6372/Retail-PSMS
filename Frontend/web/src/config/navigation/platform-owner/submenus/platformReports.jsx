import {
  FaBuilding,
  FaChartPie,
  FaCreditCard,
  FaDatabase,
  FaMoneyBillWave,
  FaReceipt,
  FaServer,
  FaShieldAlt,
  FaStore,
  FaUsers,
} from "react-icons/fa";

const platformReportsSubmenu = [
      {
        id: "platform-overview-report",
        label: "Platform Overview",
        icon: FaChartPie,
        path: "/reports/overview",
      },
      {
        id: "retailer-report",
        label: "Retailer Report",
        icon: FaStore,
        path: "/reports/retailers",
      },
      {
        id: "branch-report",
        label: "Branch Report",
        icon: FaBuilding,
        path: "/reports/branches",
      },
      {
        id: "subscription-report",
        label: "Subscription Report",
        icon: FaCreditCard,
        path: "/reports/subscriptions",
      },
      {
        id: "platform-revenue-report",
        label: "Revenue Report",
        icon: FaMoneyBillWave,
        path: "/reports/revenue",
      },
      {
        id: "payment-report",
        label: "Payment Report",
        icon: FaReceipt,
        path: "/reports/payments",
      },
      {
        id: "user-report",
        label: "User Report",
        icon: FaUsers,
        path: "/reports/users",
      },
      {
        id: "audit-report",
        label: "Audit Report",
        icon: FaShieldAlt,
        path: "/reports/audit",
      },
      {
        id: "backup-report",
        label: "Backup Report",
        icon: FaDatabase,
        path: "/reports/backups",
      },
      {
        id: "system-report",
        label: "System Report",
        icon: FaServer,
        path: "/reports/system",
      },
    ];

export default platformReportsSubmenu;
