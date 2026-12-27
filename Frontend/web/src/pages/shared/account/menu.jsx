import { FaBell, FaHistory, FaKey, FaUserEdit } from "react-icons/fa";

export const accountMenu = [
  { label: "My Profile", path: "/account/profile", icon: FaUserEdit },
  { label: "Change Password", path: "/account/change-password", icon: FaKey },
  { label: "My Activity", path: "/account/activity", icon: FaHistory },
  {
    label: "Notification Preferences",
    path: "/account/notifications",
    icon: FaBell,
  },
];
