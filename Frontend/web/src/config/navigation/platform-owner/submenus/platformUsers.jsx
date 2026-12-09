import {
  FaHistory,
  FaShieldAlt,
  FaUserClock,
  FaUsers,
} from "react-icons/fa";

const platformUsersSubmenu = [
      {
        id: "platform-user-list",
        label: "All Platform Users",
        icon: FaUsers,
        path: "/platform-users",
      },
      {
        id: "platform-roles",
        label: "Roles & Permissions",
        icon: FaShieldAlt,
        path: "/platform-users/roles",
      },
      {
        id: "platform-user-sessions",
        label: "User Sessions",
        icon: FaUserClock,
        path: "/platform-users/sessions",
      },
      {
        id: "platform-user-activity",
        label: "User Activity",
        icon: FaHistory,
        path: "/platform-users/activity",
      },
    ];

export default platformUsersSubmenu;
