import {
  FaBell,
  FaHistory,
  FaKey,
  FaSignOutAlt,
  FaUserEdit,
} from "react-icons/fa";

const accountSubmenu = [
      {
        id: "profile",
        label: "Profile",
        icon: FaUserEdit,
        path: "/account/profile",
      },
      {
        id: "change-password",
        label: "Change Password",
        icon: FaKey,
        path: "/account/change-password",
      },
      {
        id: "activity-log",
        label: "My Activity",
        icon: FaHistory,
        path: "/account/activity",
      },
      {
        id: "notification-settings",
        label: "Notification Preferences",
        icon: FaBell,
        path: "/account/notifications",
      },
      {
        id: "logout",
        label: "Logout",
        icon: FaSignOutAlt,
        path: "/logout",
      },
    ];

export default accountSubmenu;
