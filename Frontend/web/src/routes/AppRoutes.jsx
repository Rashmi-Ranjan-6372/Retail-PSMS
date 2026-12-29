import { salesRoutes } from "../pages/retailer/routes/salesRoutes";
import { purchaseRoutes } from "../pages/retailer/routes/purchaseRoutes";
import { inventoryRoutes } from "../pages/retailer/routes/inventoryRoutes";
import { retailerRoutes } from "../pages/retailer/routes/retailerRoutes";
import { retailerPages } from "../pages/retailer/navigation/retailerPages";
import { lazy, Suspense } from "react";
import PageLoader from "../components/common/loaders/PageLoader";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import communicationSubmenu from "../pages/platform-owner/communication-center/submenu";
import { accountMenu } from "../pages/shared/account/menu";
import supportCenterSubmenu from "../pages/platform-owner/support-center/submenu";
import auditSecuritySubmenu from "../pages/platform-owner/audit-security/submenu";

import platformReportsSubmenu from "../pages/platform-owner/platform-reports/submenu";

const CommunicationCenter = lazy(
  () =>
    import("../pages/platform-owner/communication-center/CommunicationCenter"),
);
const NotificationTemplates = lazy(
  () =>
    import("../pages/platform-owner/system-settings/notification-templates/NotificationTemplates"),
);
const Account = lazy(() => import("../pages/shared/account/Account"));
const SupportCenter = lazy(
  () => import("../pages/platform-owner/support-center/SupportCenter"),
);
const PlatformReports = lazy(
  () => import("../pages/platform-owner/platform-reports/PlatformReports"),
);
const AuditSecurity = lazy(
  () => import("../pages/platform-owner/audit-security/AuditSecurity"),
);

const Login = lazy(() => import("../pages/Auth/Login"));
const VerifyOTP = lazy(() => import("../pages/Auth/VerifyOTP"));
const ForgotPassword = lazy(() => import("../pages/Auth/ForgotPassword"));
const ResetPassword = lazy(() => import("../pages/Auth/ResetPassword"));

const Insights = lazy(() => import("../pages/shared/insights/Insights"));
const Notifications = lazy(
  () => import("../pages/shared/notifications/Notifications"),
);
const PlatformSettings = lazy(
  () => import("../pages/platform-owner/system-settings/PlatformSettings"),
);
const EmailSettings = lazy(() => import("../pages/shared/email/EmailSettings"));
const Dashboard = lazy(() => import("../pages/shared/dashboard/Dashboard"));

const SubscriptionPlans = lazy(
  () =>
    import("../pages/platform-owner/subscription-management/subscription-plans/SubscriptionPlans"),
);
const AllSubscriptions = lazy(
  () =>
    import("../pages/platform-owner/subscription-management/all-subscriptions/AllSubscriptions"),
);
const SubscriptionRequests = lazy(
  () =>
    import("../pages/platform-owner/subscription-management/subscription-requests/SubscriptionRequests"),
);
const SubscriptionHistory = lazy(
  () =>
    import("../pages/platform-owner/subscription-management/subscription-history/SubscriptionHistory"),
);
const BackupOperations = lazy(
  () =>
    import("../pages/platform-owner/backup-recovery/backup-operations/BackupOperations"),
);
const BackupHistory = lazy(
  () =>
    import("../pages/platform-owner/backup-recovery/backup-history/BackupHistory"),
);
const RestoreBackup = lazy(
  () =>
    import("../pages/platform-owner/backup-recovery/restore-backup/RestoreBackup"),
);

import ProtectedRoute from "./ProtectedRoute";
import { ServiceMonitor, StatusPage } from "../pages/shared/ServiceStatus";

const Layout = lazy(() => import("../components/common/layout/Layout"));

function SearchDestination({ component: Page, ...props }) {
  const { state, key } = useLocation();
  return (
    <Page
      key={state?.globalSearch ? key : props.section}
      initialSearch={state?.globalSearch}
      {...props}
    />
  );
}

const AppRoutes = () => {
  return (
    <BrowserRouter>
      <ServiceMonitor />
      <Suspense fallback={<PageLoader fullScreen text="Loading workspace…" />}>
        <Routes>
          {/* Public Routes */}
          <Route path="/server-down" element={<StatusPage type="server-down" preview />} />
          <Route path="/maintenance" element={<StatusPage type="maintenance" preview />} />
          <Route path="/" element={<Navigate to="/login" replace />} />

          <Route path="/login" element={<Login />} />
          <Route path="/verify-otp" element={<VerifyOTP />} />
          <Route
            path="/set-password/:token"
            element={<ResetPassword initialSetup />}
          />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route
            path="/reset-password/:uid/:token"
            element={<ResetPassword />}
          />

          {/* Authenticated Routes */}
          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            {accountMenu.map((item) => (
              <Route
                key={item.path}
                path={item.path}
                element={<Account key={item.path} item={item} />}
              />
            ))}
            <Route
              path="/account"
              element={<Navigate to="/account/profile" replace />}
            />
            {[
              ...retailerRoutes,
              ...inventoryRoutes,
              ...purchaseRoutes,
              ...salesRoutes,
            ].map(({ path, component: Page, props, roles }) => (
              <Route
                key={path}
                path={path}
                element={
                  <ProtectedRoute roles={roles}>
                    <Page key={path} {...props} />
                  </ProtectedRoute>
                }
              />
            ))}
            <Route path="/insights" element={
              <ProtectedRoute roles={["admin", "superadmin"]}><Insights /></ProtectedRoute>
            } />
            <Route path="/platform-health" element={
              <ProtectedRoute roles={["platform_owner"]}><Insights platform /></ProtectedRoute>
            } />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route
              path="/notifications/snoozed"
              element={<Notifications />}
            />
            <Route
              path={retailerPages.notifications.path}
              element={<Notifications />}
            />

            {/* Platform Owner Routes */}
            <Route
              path="/subscriptions/plans"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <SearchDestination component={SubscriptionPlans} />
                </ProtectedRoute>
              }
            />
            <Route
              path="/subscriptions/retailers"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <AllSubscriptions />
                </ProtectedRoute>
              }
            />
            <Route
              path="/subscriptions/requests"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <SubscriptionRequests />
                </ProtectedRoute>
              }
            />
            <Route
              path="/subscriptions/history"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <SubscriptionHistory />
                </ProtectedRoute>
              }
            />
            {communicationSubmenu.map((item) => (
              <Route
                key={item.id}
                path={item.path}
                element={
                  <ProtectedRoute roles={["platform_owner"]}>
                    <CommunicationCenter key={item.id} section={item} />
                  </ProtectedRoute>
                }
              />
            ))}
            <Route
              path="/settings/notification-templates"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <NotificationTemplates />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings/email"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <EmailSettings key="platform" />
                </ProtectedRoute>
              }
            />
            {supportCenterSubmenu.map((item) => (
              <Route
                key={item.id}
                path={item.path}
                element={
                  <ProtectedRoute roles={["platform_owner"]}>
                    <SupportCenter key={item.id} section={item} />
                  </ProtectedRoute>
                }
              />
            ))}
            <Route
              path="/support/open"
              element={<Navigate to="/support/tickets?status=open" replace />}
            />
            <Route
              path="/support/in-progress"
              element={
                <Navigate to="/support/tickets?status=in_progress" replace />
              }
            />
            <Route
              path="/support/closed"
              element={<Navigate to="/support/tickets?status=closed" replace />}
            />
            <Route
              path="/support/categories"
              element={<Navigate to="/support/analytics" replace />}
            />
            {platformReportsSubmenu.map(({ id, label, path }) => (
              <Route
                key={id}
                path={path}
                element={
                  <ProtectedRoute roles={["platform_owner"]}>
                    <SearchDestination
                      component={PlatformReports}
                      section={id}
                      title={label}
                    />
                  </ProtectedRoute>
                }
              />
            ))}
            <Route
              path="/reports/payments"
              element={<Navigate to="/reports/revenue" replace />}
            />
            <Route
              path="/reports/audit"
              element={<Navigate to="/audit/security-reports" replace />}
            />
            <Route
              path="/reports/backups"
              element={<Navigate to="/backups/history" replace />}
            />
            {auditSecuritySubmenu.map(({ id, label, path }) => (
              <Route
                key={id}
                path={path}
                element={
                  <ProtectedRoute roles={["platform_owner"]}>
                    <AuditSecurity key={id} section={id} title={label} />
                  </ProtectedRoute>
                }
              />
            ))}
            <Route
              path="/settings/platform"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <PlatformSettings />
                </ProtectedRoute>
              }
            />
            <Route
              path="/email-config/platform"
              element={<Navigate to="/settings/email" replace />}
            />
            <Route
              path="/backups/operations"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <BackupOperations />
                </ProtectedRoute>
              }
            />
            <Route
              path="/backups/create"
              element={<Navigate to="/backups/operations" replace />}
            />
            <Route
              path="/backups/history"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <BackupHistory />
                </ProtectedRoute>
              }
            />
            <Route
              path="/backups/restore"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <RestoreBackup />
                </ProtectedRoute>
              }
            />
            <Route
              path="/backups/schedule"
              element={<Navigate to="/backups/operations" replace />}
            />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
};

export default AppRoutes;
