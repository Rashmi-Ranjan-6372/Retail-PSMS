import { FaDatabase, FaHistory, FaSyncAlt } from "react-icons/fa";

export function buildBackupMenu(basePath, operations = "operations") {
  return {
    id: "backup",
    label: "Backups",
    icon: FaDatabase,
    children: [
      { id: "backup-operations", label: "Backup Operations", icon: FaDatabase, path: `${basePath}/${operations}` },
      { id: "backup-history", label: "Backup History", icon: FaHistory, path: `${basePath}/history` },
      { id: "restore-backup", label: "Restore Backup", icon: FaSyncAlt, path: `${basePath}/restore` },
    ],
  };
}
