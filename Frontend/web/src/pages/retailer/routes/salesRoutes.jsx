import { lazy } from "react";
import { ROLES } from "../../../config/roles";
import { salesMenu } from "../navigation/adminSidebar";

const salesPage = lazy(() => import("../sales/Sales"));

export const salesRoutes = salesMenu.map(({ path, id, label }) => ({
  path, component: salesPage, props: { section: id, title: label },
  roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN],
}));
