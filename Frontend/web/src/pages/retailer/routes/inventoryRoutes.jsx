import { Navigate } from "react-router-dom";
import { lazy } from "react";
import { ROLES } from "../../../config/roles";
import { inventoryMenu } from "../navigation/adminSidebar";

const operationsPage = lazy(() => import("../inventory/Operations"));
const inventoryPage = lazy(() => import("../inventory/Inventory"));

const inventoryPages = {
  operations: operationsPage,
  "rack-management": lazy(() => import("../racks/RackManagement")),
};

export const inventoryRoutes = inventoryMenu.map(({ path, id, label }) => ({
  path, component: inventoryPages[id] ?? inventoryPage, props: { section: id, title: label },
  roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN, ...(id === "rack-management" ? [ROLES.STAFF] : [])],
}));

// Keep existing bookmarks pointing to the expired batches tab.
inventoryRoutes.push({
  path: "/inventory/expired-stock",
  component: () => <Navigate to="/inventory/expiry-damages?tab=expired" replace />,
  roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN],
});
