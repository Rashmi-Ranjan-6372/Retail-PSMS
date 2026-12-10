import {
  FaDatabase,
  FaHistory,
  FaSyncAlt,
} from "react-icons/fa";

const backupRecoverySubmenu = [
  {
    id: "backup-operations",
    label: "Backup Operations",
    icon: FaDatabase,
    path: "/backups/operations",
  },
  {
    id: "backup-history",
    label: "Backup History",
    icon: FaHistory,
    path: "/backups/history",
  },
  {
    id: "restore-backup",
    label: "Restore Backup",
    icon: FaSyncAlt,
    path: "/backups/restore",
  },
];

export default backupRecoverySubmenu;
