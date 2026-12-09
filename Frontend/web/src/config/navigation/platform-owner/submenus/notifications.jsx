import {
  FaBell,
  FaCreditCard,
  FaEnvelope,
  FaFileAlt,
} from "react-icons/fa";

const notificationsSubmenu = [
      {
        id: "announcements",
        label: "Announcements",
        icon: FaBell,
        path: "/notifications/announcements",
      },
      {
        id: "email-broadcast",
        label: "Email Broadcast",
        icon: FaEnvelope,
        path: "/notifications/email",
      },
      {
        id: "sms-notifications",
        label: "SMS Notifications",
        icon: FaBell,
        path: "/notifications/sms",
      },
      {
        id: "subscription-alerts",
        label: "Subscription Alerts",
        icon: FaCreditCard,
        path: "/notifications/subscription-alerts",
      },
      {
        id: "system-notifications",
        label: "System Notifications",
        icon: FaBell,
        path: "/notifications/system",
      },
      {
        id: "notification-templates",
        label: "Notification Templates",
        icon: FaFileAlt,
        path: "/notifications/templates",
      },
    ];

export default notificationsSubmenu;
