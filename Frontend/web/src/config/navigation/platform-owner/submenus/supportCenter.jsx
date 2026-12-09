import {
  FaChartBar,
  FaCheckCircle,
  FaClipboardList,
  FaExclamationTriangle,
  FaHistory,
} from "react-icons/fa";

const supportCenterSubmenu = [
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
    ];

export default supportCenterSubmenu;
