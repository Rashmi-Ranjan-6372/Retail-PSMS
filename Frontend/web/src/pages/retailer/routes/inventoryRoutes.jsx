import { lazy } from "react";
import { ROLES } from "../../../config/roles";
import { inventoryMenu } from "../navigation/adminSidebar";

const inventoryPage = lazy(() => import("../inventory/Inventory"));

export const inventoryRoutes = inventoryMenu.map(({ path, id, label }) => ({
  path, component: inventoryPage, props: { section: id, title: label },
  roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN],
}));
