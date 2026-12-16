import { lazy } from "react";
import { ROLES } from "../../../config/roles";
import { masterMenu } from "../navigation/superAdminSidebar";

const mastersPage = lazy(() => import("../masters/Masters"));

export const masterRoutes = masterMenu.map(({ id, path }) => ({
  path,
  component: mastersPage,
  props: { section: id },
  roles: [ROLES.SUPER_ADMIN],
}));
