import { FaCog, FaPercentage } from "react-icons/fa";
import { buildBackupMenu } from "../../shared/settings/backupMenu";
import { retailerPages } from "../navigation/retailerPages";

export const backups = buildBackupMenu("/settings/backup", "create");
export const backupMenu = backups.children;
export const settingsMenu = [
  { id: "general-settings", ...retailerPages.general },
  { id: "retailer-email-settings", ...retailerPages.email },
  { id: "financial-years", ...retailerPages.years },
  { id: "tax-settings", label: "GST / Tax Settings", icon: FaPercentage, path: "/settings/tax" },
  { id: "system-preferences", label: "System Preferences", icon: FaCog, path: "/settings/preferences" },
];
