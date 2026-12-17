import { lazy } from "react";
import { ROLES } from "../../../config/roles";
import { purchaseMenu } from "../navigation/adminSidebar";

const purchasePage = lazy(() => import("../purchases/Purchases"));

export const purchaseRoutes = purchaseMenu.map(({ path, id, label }) => ({
  path, component: purchasePage, props: { section: id, title: label },
  roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN],
}));

purchaseRoutes.push({
  path: "/inventory/stock-in/review/:scanId",
  component: purchasePage,
  props: { section: "invoice-review" },
  roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN],
});
