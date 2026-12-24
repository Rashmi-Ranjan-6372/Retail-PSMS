import { FaClipboardList, FaHeadset } from "react-icons/fa";

export const supportMenu = {
  id: "retailer-support", label: "Support", icon: FaHeadset,
  children: [
    { id: "support-desk", label: "Support Desk", icon: FaClipboardList, path: "/support/my-tickets" },
  ],
};
