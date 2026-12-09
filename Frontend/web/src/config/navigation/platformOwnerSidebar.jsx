import {
  FaBell,
  FaChartBar,
  FaCog,
  FaCreditCard,
  FaDatabase,
  FaHeadset,
  FaMoneyBillWave,
  FaShieldAlt,
  FaStore,
  FaTachometerAlt,
  FaUserCircle,
  FaUserShield,
} from "react-icons/fa";

import retailerManagementSubmenu from "./platform-owner/submenus/retailerManagement";
import platformUsersSubmenu from "./platform-owner/submenus/platformUsers";
import subscriptionsSubmenu from "./platform-owner/submenus/subscriptions";
import paymentsSubmenu from "./platform-owner/submenus/payments";
import supportCenterSubmenu from "./platform-owner/submenus/supportCenter";
import backupRecoverySubmenu from "./platform-owner/submenus/backupRecovery";
import auditSecuritySubmenu from "./platform-owner/submenus/auditSecurity";
import notificationsSubmenu from "./platform-owner/submenus/notifications";
import platformReportsSubmenu from "./platform-owner/submenus/platformReports";
import systemSettingsSubmenu from "./platform-owner/submenus/systemSettings";
import accountSubmenu from "./platform-owner/submenus/account";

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
    children: retailerManagementSubmenu,
  },

  // =====================================================
  // PLATFORM USER MANAGEMENT
  // =====================================================

  {
    id: "platform-users",
    label: "Platform User Management",
    icon: FaUserShield,
    children: platformUsersSubmenu,
  },

  // =====================================================
  // SUBSCRIPTION MANAGEMENT
  // =====================================================

  {
    id: "subscription-management",
    label: "Subscription Management",
    icon: FaCreditCard,
    children: subscriptionsSubmenu,
  },

  // =====================================================
  // PAYMENT MANAGEMENT
  // =====================================================

  {
    id: "payment-management",
    label: "Payment Management",
    icon: FaMoneyBillWave,
    children: paymentsSubmenu,
  },

  // =====================================================
  // SUPPORT CENTER
  // =====================================================

  {
    id: "support-center",
    label: "Support Center",
    icon: FaHeadset,
    children: supportCenterSubmenu,
  },

  // =====================================================
  // BACKUP & RECOVERY
  // =====================================================

  {
    id: "backup",
    label: "Backup & Recovery",
    icon: FaDatabase,
    children: backupRecoverySubmenu,
  },

  // =====================================================
  // AUDIT & SECURITY
  // =====================================================

  {
    id: "audit-security",
    label: "Audit & Security",
    icon: FaShieldAlt,
    children: auditSecuritySubmenu,
  },

  // =====================================================
  // NOTIFICATIONS
  // =====================================================

  {
    id: "notifications",
    label: "Notifications",
    icon: FaBell,
    children: notificationsSubmenu,
  },

  // =====================================================
  // PLATFORM REPORTS
  // =====================================================

  {
    id: "reports",
    label: "Platform Reports",
    icon: FaChartBar,
    children: platformReportsSubmenu,
  },

  // =====================================================
  // SYSTEM SETTINGS
  // =====================================================

  {
    id: "system-settings",
    label: "System Settings",
    icon: FaCog,
    children: systemSettingsSubmenu,
  },

  // =====================================================
  // ACCOUNT
  // =====================================================

  {
    id: "account",
    label: "Account",
    icon: FaUserCircle,
    children: accountSubmenu,
  },
];

export default platformOwnerSidebar;
