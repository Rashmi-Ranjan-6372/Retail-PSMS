import { FaUsers, FaDesktop, FaHistory, FaClipboardList } from "react-icons/fa";

export const userMenu = [
  { id: "users-list", label: "Users", path: "/users", icon: FaUsers },
  { id: "user-sessions", label: "User Sessions", path: "/users/sessions", icon: FaDesktop },
  { id: "login-logs", label: "Login Logs", path: "/users/login-logs", icon: FaHistory },
  { id: "audit-logs", label: "Audit Logs", path: "/users/audit-logs", icon: FaClipboardList },
];
