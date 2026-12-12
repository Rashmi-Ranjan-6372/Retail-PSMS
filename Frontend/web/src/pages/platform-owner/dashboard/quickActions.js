import { FaPlus, FaStore, FaCreditCard, FaDatabase, FaShieldAlt, FaCog } from "react-icons/fa";

export const quickActions = [
  { label: "Add Retailer", path: "/retailers/create", icon: FaPlus, tone: "teal" },
  { label: "All Retailers", path: "/retailers", icon: FaStore, tone: "blue" },
  { label: "Subscriptions", path: "/subscriptions/retailers", icon: FaCreditCard, tone: "violet" },
  { label: "Backups", path: "/backups/operations", icon: FaDatabase, tone: "amber" },
  { label: "Audit Logs", path: "/audit/logs", icon: FaShieldAlt, tone: "rose" },
  { label: "System Settings", path: "/settings/platform", icon: FaCog, tone: "green" },
];
