import {
  FaTachometerAlt,
  FaStore,
  FaCreditCard,
  FaMoneyBillWave,
  FaHeadset,
  FaDatabase,
  FaShieldAlt,
  FaBell,
  FaChartBar,
  FaCog,
  FaUserCircle,
  FaSignOutAlt,
  FaKey,
  FaUsers,
  FaCodeBranch,
  FaChartPie,
  FaClipboardCheck,
  FaHistory,
  FaRocket,
  FaSyncAlt,
  FaBuilding,
  FaEnvelope,
  FaFileAlt,
  FaCheckCircle,
  FaExclamationTriangle,
  FaChartLine,
  FaCalendarAlt,
  FaReceipt,
  FaUserEdit,
  FaUserClock,
  FaClipboardList,
  FaServer,
  FaUserShield,
  FaSlidersH,
} from "react-icons/fa";

const platformOwnerSidebar = [
  // =====================================================
  // PLATFORM DASHBOARD
  // =====================================================

  {
    id: "dashboard",
    label: "Dashboard",
    icon: FaTachometerAlt,
    path: "/dashboard",
    exact: true,
  },

  // =====================================================
  // RETAILER MANAGEMENT
  // =====================================================

  {
    id: "retailer-management",
    label: "Retailer Management",
    icon: FaStore,
    children: [
      {
        id: "retailers",
        label: "All Retailers",
        icon: FaStore,
        path: "/retailers",
      },
      {
        id: "retailer-requests",
        label: "Retailer Requests",
        icon: FaClipboardCheck,
        path: "/retailers/requests",
      },
      {
        id: "retailer-branches",
        label: "Retailer Branches",
        icon: FaCodeBranch,
        path: "/retailers/branches",
      },
      {
        id: "retailer-users",
        label: "Retailer Users",
        icon: FaUsers,
        path: "/retailers/users",
      },
      {
        id: "retailer-statistics",
        label: "Retailer Statistics",
        icon: FaChartPie,
        path: "/retailers/statistics",
      },
      {
        id: "retailer-status",
        label: "Retailer Status",
        icon: FaCheckCircle,
        path: "/retailers/status",
      },
    ],
  },

  // =====================================================
  // PLATFORM USER MANAGEMENT
  // =====================================================

  {
    id: "platform-users",
    label: "Platform User Management",
    icon: FaUserShield,
    children: [
      {
        id: "platform-user-list",
        label: "Platform Users",
        icon: FaUsers,
        path: "/platform-users",
      },
      {
        id: "platform-roles",
        label: "Roles & Permissions",
        icon: FaShieldAlt,
        path: "/platform-users/roles",
      },
      {
        id: "platform-user-sessions",
        label: "User Sessions",
        icon: FaUserClock,
        path: "/platform-users/sessions",
      },
      {
        id: "platform-user-activity",
        label: "User Activity",
        icon: FaHistory,
        path: "/platform-users/activity",
      },
    ],
  },

  // =====================================================
  // SUBSCRIPTION MANAGEMENT
  // =====================================================

  {
    id: "subscription-management",
    label: "Subscription Management",
    icon: FaCreditCard,
    children: [
      {
        id: "subscription-plans",
        label: "Subscription Plans",
        icon: FaCreditCard,
        path: "/subscriptions/plans",
      },
      {
        id: "retailer-subscriptions",
        label: "All Subscriptions",
        icon: FaStore,
        path: "/subscriptions/retailers",
      },
      {
        id: "trial-subscriptions",
        label: "Trial Subscriptions",
        icon: FaRocket,
        path: "/subscriptions/trials",
      },
      {
        id: "active-subscriptions",
        label: "Active Subscriptions",
        icon: FaCheckCircle,
        path: "/subscriptions/active",
      },
      {
        id: "expiring-subscriptions",
        label: "Expiring Soon",
        icon: FaExclamationTriangle,
        path: "/subscriptions/expiring",
      },
      {
        id: "expired-subscriptions",
        label: "Expired Subscriptions",
        icon: FaHistory,
        path: "/subscriptions/expired",
      },
      {
        id: "upgrade-requests",
        label: "Upgrade Requests",
        icon: FaRocket,
        path: "/subscriptions/upgrades",
      },
      {
        id: "renew-subscription",
        label: "Renewals",
        icon: FaSyncAlt,
        path: "/subscriptions/renewals",
      },
      {
        id: "subscription-history",
        label: "Subscription History",
        icon: FaHistory,
        path: "/subscriptions/history",
      },
    ],
  },

  // =====================================================
  // PAYMENT MANAGEMENT
  // =====================================================

  {
    id: "payment-management",
    label: "Payment Management",
    icon: FaMoneyBillWave,
    children: [
      {
        id: "payment-history",
        label: "Payment History",
        icon: FaReceipt,
        path: "/payments/history",
      },
      {
        id: "pending-payments",
        label: "Pending Payments",
        icon: FaMoneyBillWave,
        path: "/payments/pending",
      },
      {
        id: "failed-payments",
        label: "Failed Payments",
        icon: FaExclamationTriangle,
        path: "/payments/failed",
      },
      {
        id: "refund-requests",
        label: "Refund Requests",
        icon: FaMoneyBillWave,
        path: "/payments/refunds",
      },
      {
        id: "payment-invoices",
        label: "Invoices",
        icon: FaFileAlt,
        path: "/payments/invoices",
      },
      {
        id: "revenue-report",
        label: "Revenue Overview",
        icon: FaChartLine,
        path: "/payments/revenue",
      },
      {
        id: "tax-report",
        label: "Tax Report",
        icon: FaChartBar,
        path: "/payments/tax",
      },
    ],
  },

  // =====================================================
  // SUPPORT CENTER
  // =====================================================

  {
    id: "support-center",
    label: "Support Center",
    icon: FaHeadset,
    children: [
      {
        id: "support-tickets",
        label: "All Support Tickets",
        icon: FaClipboardList,
        path: "/support/tickets",
      },
      {
        id: "open-tickets",
        label: "Open Tickets",
        icon: FaExclamationTriangle,
        path: "/support/open",
      },
      {
        id: "tickets-in-progress",
        label: "In Progress",
        icon: FaHistory,
        path: "/support/in-progress",
      },
      {
        id: "closed-tickets",
        label: "Closed Tickets",
        icon: FaCheckCircle,
        path: "/support/closed",
      },
      {
        id: "ticket-categories",
        label: "Ticket Categories",
        icon: FaClipboardList,
        path: "/support/categories",
      },
      {
        id: "ticket-analytics",
        label: "Ticket Analytics",
        icon: FaChartBar,
        path: "/support/analytics",
      },
    ],
  },

  // =====================================================
  // BACKUP & RECOVERY
  // =====================================================

  {
    id: "backup",
    label: "Backup & Recovery",
    icon: FaDatabase,
    children: [
      {
        id: "backup-dashboard",
        label: "Backup Dashboard",
        icon: FaChartPie,
        path: "/backups",
      },
      {
        id: "create-backup",
        label: "Create Backup",
        icon: FaDatabase,
        path: "/backups/create",
      },
      {
        id: "backup-history",
        label: "Backup History",
        icon: FaHistory,
        path: "/backups/history",
      },
      {
        id: "download-backup",
        label: "Download Backup",
        icon: FaDatabase,
        path: "/backups/download",
      },
      {
        id: "restore-backup",
        label: "Restore Backup",
        icon: FaSyncAlt,
        path: "/backups/restore",
      },
      {
        id: "backup-schedule",
        label: "Backup Schedule",
        icon: FaCalendarAlt,
        path: "/backups/schedule",
      },
      {
        id: "storage-usage",
        label: "Storage Usage",
        icon: FaServer,
        path: "/backups/storage",
      },
    ],
  },

  // =====================================================
  // AUDIT & SECURITY
  // =====================================================

  {
    id: "audit-security",
    label: "Audit & Security",
    icon: FaShieldAlt,
    children: [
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
    ],
  },

  // =====================================================
  // NOTIFICATIONS
  // =====================================================

  {
    id: "notifications",
    label: "Notifications",
    icon: FaBell,
    children: [
      {
        id: "announcements",
        label: "Announcements",
        icon: FaBell,
        path: "/notifications/announcements",
      },
      {
        id: "email-broadcast",
        label: "Email Broadcast",
        icon: FaEnvelope,
        path: "/notifications/email",
      },
      {
        id: "sms-notifications",
        label: "SMS Notifications",
        icon: FaBell,
        path: "/notifications/sms",
      },
      {
        id: "subscription-alerts",
        label: "Subscription Alerts",
        icon: FaCreditCard,
        path: "/notifications/subscription-alerts",
      },
      {
        id: "system-notifications",
        label: "System Notifications",
        icon: FaBell,
        path: "/notifications/system",
      },
      {
        id: "notification-templates",
        label: "Notification Templates",
        icon: FaFileAlt,
        path: "/notifications/templates",
      },
    ],
  },

  // =====================================================
  // PLATFORM REPORTS
  // =====================================================

  {
    id: "reports",
    label: "Platform Reports",
    icon: FaChartBar,
    children: [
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
        id: "revenue-report",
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
    ],
  },

  // =====================================================
  // SYSTEM SETTINGS
  // =====================================================

  {
    id: "system-settings",
    label: "System Settings",
    icon: FaCog,
    children: [
      {
        id: "platform-settings",
        label: "Platform Settings",
        icon: FaSlidersH,
        path: "/settings/platform",
      },
      {
        id: "general-settings",
        label: "General Settings",
        icon: FaCog,
        path: "/settings/general",
      },
      {
        id: "smtp-settings",
        label: "SMTP Settings",
        icon: FaEnvelope,
        path: "/email-config/platform",
      },
      {
        id: "retailer-email-settings",
        label: "Retailer Email Settings",
        icon: FaStore,
        path: "/email-config/retailers",
      },
      {
        id: "sms-settings",
        label: "SMS Settings",
        icon: FaBell,
        path: "/settings/sms",
      },
      {
        id: "backup-settings",
        label: "Backup Settings",
        icon: FaDatabase,
        path: "/settings/backup",
      },
      {
        id: "storage-settings",
        label: "Storage Settings",
        icon: FaDatabase,
        path: "/settings/storage",
      },
      {
        id: "api-settings",
        label: "API Settings",
        icon: FaCog,
        path: "/settings/api",
      },
      {
        id: "maintenance-mode",
        label: "Maintenance Mode",
        icon: FaCog,
        path: "/settings/maintenance",
      },
      {
        id: "system-configuration",
        label: "System Configuration",
        icon: FaSlidersH,
        path: "/settings/configuration",
      },
    ],
  },

  // =====================================================
  // ACCOUNT
  // =====================================================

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
        id: "activity-log",
        label: "My Activity",
        icon: FaHistory,
        path: "/account/activity",
      },
      {
        id: "notification-settings",
        label: "Notification Preferences",
        icon: FaBell,
        path: "/account/notifications",
      },
      {
        id: "logout",
        label: "Logout",
        icon: FaSignOutAlt,
        path: "/logout",
      },
    ],
  },
];

export default platformOwnerSidebar;
