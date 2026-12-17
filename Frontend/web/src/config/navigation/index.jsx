import { ROLES } from "../roles";

import adminSidebar from "../../pages/retailer/navigation/adminSidebar";
import cashierSidebar from "../../pages/retailer/navigation/cashierSidebar";
import pharmacistSidebar from "../../pages/retailer/navigation/pharmacistSidebar";
import platformOwnerSidebar from "./platformOwnerSidebar";
import staffSidebar from "../../pages/retailer/navigation/staffSidebar";
import storeManagerSidebar from "../../pages/retailer/navigation/storeManagerSidebar";
import superAdminSidebar from "../../pages/retailer/navigation/superAdminSidebar";

const sidebarMap = {
  [ROLES.ADMIN]: adminSidebar.map(item => item.id === "expenses" ? {
    ...item,
    children: item.children.filter(child => child.id === "expenses-list"),
  } : item),
  [ROLES.CASHIER]: cashierSidebar,
  [ROLES.PHARMACIST]: pharmacistSidebar,
  [ROLES.PLATFORM_OWNER]: platformOwnerSidebar,
  [ROLES.STAFF]: staffSidebar,
  [ROLES.STORE_MANAGER]: storeManagerSidebar,
  [ROLES.SUPER_ADMIN]: superAdminSidebar,
};

export const getSidebarByRole = (role) => sidebarMap[role] || [];