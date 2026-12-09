import {
  FaBell,
  FaCog,
  FaDatabase,
  FaEnvelope,
  FaSlidersH,
  FaStore,
} from "react-icons/fa";

const systemSettingsSubmenu = [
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
    ];

export default systemSettingsSubmenu;
