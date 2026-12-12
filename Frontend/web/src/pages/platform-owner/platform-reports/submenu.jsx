import { FaBuilding, FaChartPie, FaCreditCard, FaMoneyBillWave, FaServer, FaStore, FaUsers } from "react-icons/fa";

const platformReportsSubmenu = [
  { id: "platform-overview-report", label: "Platform Overview", icon: FaChartPie, path: "/reports/overview" },
  { id: "retailer-report", label: "Retailer Report", icon: FaStore, path: "/reports/retailers" },
  { id: "branch-report", label: "Branch Report", icon: FaBuilding, path: "/reports/branches" },
  { id: "subscription-report", label: "Subscription Report", icon: FaCreditCard, path: "/reports/subscriptions" },
  { id: "platform-revenue-report", label: "Revenue & Payment Report", icon: FaMoneyBillWave, path: "/reports/revenue" },
  { id: "user-report", label: "User Report", icon: FaUsers, path: "/reports/users" },
  { id: "system-report", label: "System Report", icon: FaServer, path: "/reports/system" },
];

export default platformReportsSubmenu;
