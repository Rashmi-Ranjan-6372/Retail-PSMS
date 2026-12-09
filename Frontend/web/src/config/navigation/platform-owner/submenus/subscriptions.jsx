import {
  FaArrowUp,
  FaCheckCircle,
  FaCreditCard,
  FaExclamationTriangle,
  FaHistory,
  FaRocket,
  FaStore,
  FaSyncAlt,
} from "react-icons/fa";

const subscriptionsSubmenu = [
      {
        id: "subscription-plans",
        label: "Subscription Plans",
        icon: FaCreditCard,
        path: "/subscriptions/plans",
      },
      {
        id: "retailer-subscriptions",
        label: "All Subscriptions",
        icon: FaStore,
        path: "/subscriptions/retailers",
      },
      {
        id: "trial-subscriptions",
        label: "Trial Subscriptions",
        icon: FaRocket,
        path: "/subscriptions/trials",
      },
      {
        id: "active-subscriptions",
        label: "Active Subscriptions",
        icon: FaCheckCircle,
        path: "/subscriptions/active",
      },
      {
        id: "expiring-subscriptions",
        label: "Expiring Soon",
        icon: FaExclamationTriangle,
        path: "/subscriptions/expiring",
      },
      {
        id: "expired-subscriptions",
        label: "Expired Subscriptions",
        icon: FaHistory,
        path: "/subscriptions/expired",
      },
      {
        id: "upgrade-requests",
        label: "Upgrade Requests",
        icon: FaArrowUp,
        path: "/subscriptions/upgrades",
      },
      {
        id: "renew-subscription",
        label: "Renewals",
        icon: FaSyncAlt,
        path: "/subscriptions/renewals",
      },
      {
        id: "subscription-history",
        label: "Subscription History",
        icon: FaHistory,
        path: "/subscriptions/history",
      },
    ];

export default subscriptionsSubmenu;
