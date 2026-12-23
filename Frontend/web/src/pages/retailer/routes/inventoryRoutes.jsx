import { Navigate } from "react-router-dom";
import { lazy } from "react";
import { ROLES } from "../../../config/roles";
import { inventoryMenu } from "../navigation/adminSidebar";

const operationsPage = lazy(() => import("../inventory/Operations"));
const inventoryPage = lazy(() => import("../inventory/Inventory"));

export const inventoryRoutes = inventoryMenu.map(({ path, id, label }) => ({
  path, component: id === "operations" ? operationsPage : inventoryPage, props: { section: id, title: label },
  roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN],
}));

// Keep existing bookmarks pointing to the expired batches tab.
inventoryRoutes.push({
  path: "/inventory/expired-stock",
  component: () => <Navigate to="/inventory/expiry-damages?tab=expired" replace />,
  roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN],
});
