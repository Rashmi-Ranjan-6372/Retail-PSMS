import {
  FaCreditCard,
  FaStore,
  FaClipboardList,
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
    id: "subscription-requests",
    label: "Subscription Requests",
    icon: FaClipboardList,
    path: "/subscriptions/requests",
  },
];

export default subscriptionsSubmenu;
