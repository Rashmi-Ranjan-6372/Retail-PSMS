import { FaUsers, FaDesktop, FaHistory, FaShieldAlt, FaClipboardList } from "react-icons/fa";

export const retailerAuditMenu = [
  { id: "audit-logs", label: "Audit Logs", path: "/users/audit-logs", icon: FaClipboardList },
  { id: "login-logs", label: "Login History", path: "/users/login-logs", icon: FaHistory },
  { id: "user-sessions", label: "User Sessions", path: "/users/sessions", icon: FaDesktop },
  { id: "locked-accounts", label: "Locked Accounts", path: "/users/locked-accounts", icon: FaShieldAlt },
];

export const userMenu = [
  { id: "users-list", label: "Users", path: "/users", icon: FaUsers },
  ...retailerAuditMenu,
];
