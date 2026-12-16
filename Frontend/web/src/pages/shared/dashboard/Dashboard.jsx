import { lazy } from "react";
import { ROLES } from "../../../config/roles";
import useAuth from "../../../hooks/useAuth";

const PlatformDashboard = lazy(() => import("../../platform-owner/dashboard/PlatformDashboard"));
const RetailerDashboard = lazy(() => import("../../retailer/dashboard/RetailerDashboard"));

export default function Dashboard() {
  const { role } = useAuth();
  return role === ROLES.PLATFORM_OWNER ? <PlatformDashboard /> : <RetailerDashboard />;
}
