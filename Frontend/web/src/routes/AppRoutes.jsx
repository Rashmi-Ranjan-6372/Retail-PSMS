import { lazy, Suspense } from "react";
import { Center, Spinner } from "@chakra-ui/react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

const Login = lazy(() => import("../pages/Auth/Login"));
const VerifyOTP = lazy(() => import("../pages/Auth/VerifyOTP"));
const ForgotPassword = lazy(() => import("../pages/Auth/ForgotPassword"));
const ResetPassword = lazy(() => import("../pages/Auth/ResetPassword"));

const Notifications = lazy(() => import("../pages/Notifications/Notifications"));
const PlatformSettings = lazy(() => import("../pages/Settings/PlatformSettings"));
const EmailSettings = lazy(() => import("../pages/Settings/EmailSettings"));
const FinancialYears = lazy(() => import("../pages/Settings/FinancialYears"));
const Dashboard = lazy(() => import("../pages/Dashboard/Dashboard"));

const RetailerList = lazy(
  () => import("../pages/platform-owner/retailer-management/RetailerList"),
);
const RetailerCreate = lazy(
  () => import("../pages/platform-owner/retailer-management/RetailerCreate"),
);
const RetailerDetails = lazy(
  () => import("../pages/platform-owner/retailer-management/RetailerDetails"),
);
const RetailerAnalytics = lazy(
  () => import("../pages/platform-owner/retailer-management/RetailerAnalytics"),
);
const SubscriptionPlans = lazy(
  () =>
    import(
      "../pages/platform-owner/subscription-management/SubscriptionPlans"
    ),
);
const AllSubscriptions = lazy(
  () =>
    import(
      "../pages/platform-owner/subscription-management/AllSubscriptions"
    ),
);
const SubscriptionRequests = lazy(
  () =>
    import(
      "../pages/platform-owner/subscription-management/SubscriptionRequests"
    ),
);
const SubscriptionHistory = lazy(
  () =>
    import(
      "../pages/platform-owner/subscription-management/SubscriptionHistory"
    ),
);
const BackupOperations = lazy(
  () => import("../pages/platform-owner/backup-recovery/BackupOperations"),
);
const BackupHistory = lazy(
  () => import("../pages/platform-owner/backup-recovery/BackupHistory"),
);
const RestoreBackup = lazy(
  () => import("../pages/platform-owner/backup-recovery/RestoreBackup"),
);

import ProtectedRoute from "./ProtectedRoute";

import { Layout } from "../components/common/layout";

const AppRoutes = () => {
  return (
    <BrowserRouter>
      <Suspense
        fallback={
          <Center minH="60vh" role="status" aria-label="Loading page">
            <Spinner color="teal.500" />
          </Center>
        }
      >
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<Navigate to="/login" replace />} />

          <Route path="/login" element={<Login />} />
          <Route path="/verify-otp" element={<VerifyOTP />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:uid/:token" element={<ResetPassword />} />

          {/* Authenticated Routes */}
          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<Dashboard />} />
            <Route
              path="/settings/financial-years"
              element={<ProtectedRoute roles={["superadmin", "admin"]}><FinancialYears /></ProtectedRoute>}
            />
            <Route path="/notifications" element={<Notifications />} />

            {/* Platform Owner Routes */}
            <Route
              path="/retailers"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <RetailerList />
                </ProtectedRoute>
              }
            />

            <Route
              path="/retailers/create"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <RetailerCreate />
                </ProtectedRoute>
              }
            />

            <Route
              path="/retailers/statistics"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <RetailerAnalytics />
                </ProtectedRoute>
              }
            />

            <Route
              path="/retailers/:retailerId"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <RetailerDetails />
                </ProtectedRoute>
              }
            />

            <Route
              path="/subscriptions/plans"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <SubscriptionPlans />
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
            <Route
              path="/settings/platform"
              element={<ProtectedRoute roles={["platform_owner"]}><PlatformSettings /></ProtectedRoute>}
            />
            <Route
              path="/email-config/platform"
              element={<Navigate to="/settings/platform" replace />}
            />
            <Route
              path="/email-config/retailers"
              element={<ProtectedRoute roles={["superadmin"]}><EmailSettings key="retailer" retailer /></ProtectedRoute>}
            />
            <Route
              path="/backups/operations"
              element={
                <ProtectedRoute roles={["platform_owner"]}>
                  <BackupOperations />
                </ProtectedRoute>
              }
            />
            <Route path="/backups/create" element={<Navigate to="/backups/operations" replace />} />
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
            <Route path="/backups/schedule" element={<Navigate to="/backups/operations" replace />} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
};

export default AppRoutes;
