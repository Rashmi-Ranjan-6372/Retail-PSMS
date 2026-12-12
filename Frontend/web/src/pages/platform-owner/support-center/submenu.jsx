import { FaChartBar, FaClipboardList, FaTachometerAlt } from "react-icons/fa";


const supportCenterSubmenu = [
  { id: "support-dashboard", label: "Support Dashboard", icon: FaTachometerAlt, path: "/support/dashboard" },
  { id: "support-tickets", label: "All Support Tickets", icon: FaClipboardList, path: "/support/tickets" },
  { id: "ticket-analytics", label: "Ticket Analytics", icon: FaChartBar, path: "/support/analytics" },
];

export default supportCenterSubmenu;
