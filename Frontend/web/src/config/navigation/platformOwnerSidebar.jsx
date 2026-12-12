import {
  FaBullhorn,
  FaChartBar,
  FaCog,
  FaCreditCard,
  FaDatabase,
  FaHeadset,
  FaMoneyBillWave,
  FaShieldAlt,
  FaStore,
  FaTachometerAlt,
} from "react-icons/fa";

import retailerManagementSubmenu from "../../pages/platform-owner/retailer-management/submenu";
import subscriptionsSubmenu from "../../pages/platform-owner/subscription-management/submenu";
import paymentsSubmenu from "./platform-owner/submenus/payments";
import supportCenterSubmenu from "../../pages/platform-owner/support-center/submenu";
import backupRecoverySubmenu from "../../pages/platform-owner/backup-recovery/submenu";
import auditSecuritySubmenu from "../../pages/platform-owner/audit-security/submenu";
import communicationSubmenu from "../../pages/platform-owner/communication-center/submenu";
import settingsSubmenu from "../../pages/platform-owner/system-settings/submenu";
import platformReportsSubmenu from "../../pages/platform-owner/platform-reports/submenu";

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
    label: "Retailers",
    icon: FaStore,
    children: retailerManagementSubmenu,
  },

  // =====================================================
  // SUBSCRIPTION MANAGEMENT
  // =====================================================

  {
    id: "subscription-management",
    label: "Subscriptions",
    icon: FaCreditCard,
    children: subscriptionsSubmenu,
  },

  // =====================================================
  // PAYMENT MANAGEMENT
  // =====================================================

  {
    id: "payment-management",
    label: "Payments",
    icon: FaMoneyBillWave,
    children: paymentsSubmenu,
  },

  // =====================================================
  // SUPPORT CENTER
  // =====================================================

  {
    id: "support-center",
    label: "Support",
    icon: FaHeadset,
    children: supportCenterSubmenu,
  },

  // =====================================================
  // BACKUP & RECOVERY
  // =====================================================

  {
    id: "backup",
    label: "Backups",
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
  // COMMUNICATION CENTER
  // =====================================================

  {
    id: "communication-center",
    label: "Communications",
    icon: FaBullhorn,
    children: communicationSubmenu,
  },

  // =====================================================
  // PLATFORM REPORTS
  // =====================================================

  {
    id: "reports",
    label: "Reports",
    icon: FaChartBar,
    children: platformReportsSubmenu,
  },

  // =====================================================
  // SYSTEM SETTINGS
  // =====================================================

  {
    id: "system-settings",
    label: "Settings",
    icon: FaCog,
    children: settingsSubmenu,
  },
];

export default platformOwnerSidebar;
