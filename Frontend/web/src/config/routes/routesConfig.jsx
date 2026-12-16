import { authRoutes } from "./authRoutes";
import { dashboardRoutes } from "./dashboardRoutes";
import { retailerRoutes } from "../../pages/retailer/routes/retailerRoutes";
import { inventoryRoutes } from "../../pages/retailer/routes/inventoryRoutes";
import { purchaseRoutes } from "../../pages/retailer/routes/purchaseRoutes";
import { salesRoutes } from "../../pages/retailer/routes/salesRoutes";
import { reportRoutes } from "./reportRoutes";
import { accountRoutes } from "./accountRoutes";
import { settingsRoutes } from "./settingsRoutes";
import { platformRoutes } from "./platformRoutes";

export const routesConfig = [
  ...authRoutes,
  ...dashboardRoutes,
  ...retailerRoutes,
  ...inventoryRoutes,
  ...purchaseRoutes,
  ...salesRoutes,
  ...reportRoutes,
  ...accountRoutes,
  ...settingsRoutes,
  ...platformRoutes,
];