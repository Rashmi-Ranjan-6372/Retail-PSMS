import {
  FaChartBar,
  FaClipboardList,
  FaExclamationTriangle,
  FaHistory,
  FaShieldAlt,
  FaUserClock,
} from "react-icons/fa";

const auditSecuritySubmenu = [
      {
        id: "audit-logs",
        label: "Audit Logs",
        icon: FaClipboardList,
        path: "/audit/logs",
      },
      {
        id: "login-logs",
        label: "Login Logs",
        icon: FaHistory,
        path: "/audit/login-logs",
      },
      {
        id: "user-sessions",
        label: "User Sessions",
        icon: FaUserClock,
        path: "/audit/sessions",
      },
      {
        id: "failed-login-attempts",
        label: "Failed Login Attempts",
        icon: FaExclamationTriangle,
        path: "/audit/failed-logins",
      },
      {
        id: "locked-accounts",
        label: "Locked Accounts",
        icon: FaShieldAlt,
        path: "/audit/locked-accounts",
      },
      {
        id: "security-reports",
        label: "Security Reports",
        icon: FaChartBar,
        path: "/audit/security-reports",
      },
      {
        id: "api-logs",
        label: "API Logs",
        icon: FaClipboardList,
        path: "/audit/api-logs",
      },
      {
        id: "activity-timeline",
        label: "Activity Timeline",
        icon: FaHistory,
        path: "/audit/activity",
      },
    ];

export default auditSecuritySubmenu;
