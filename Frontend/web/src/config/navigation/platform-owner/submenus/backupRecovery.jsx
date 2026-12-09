import {
  FaCalendarAlt,
  FaChartPie,
  FaDatabase,
  FaHistory,
  FaServer,
  FaSyncAlt,
} from "react-icons/fa";

const backupRecoverySubmenu = [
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
    ];

export default backupRecoverySubmenu;
