import { FaChartBar, FaClipboardList, FaHistory, FaShieldAlt, FaUserClock } from "react-icons/fa";

const auditSecuritySubmenu = [
  { id: "audit-logs", label: "Audit Logs", icon: FaClipboardList, path: "/audit/logs" },
  { id: "login-logs", label: "Login History", icon: FaHistory, path: "/audit/login-logs" },
  { id: "user-sessions", label: "User Sessions", icon: FaUserClock, path: "/audit/sessions" },
  { id: "locked-accounts", label: "Locked Accounts", icon: FaShieldAlt, path: "/audit/locked-accounts" },
  { id: "security-reports", label: "Security Reports", icon: FaChartBar, path: "/audit/security-reports" },
];

export default auditSecuritySubmenu;
