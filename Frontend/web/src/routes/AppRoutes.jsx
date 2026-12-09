import { lazy, Suspense } from "react";
import { Center, Spinner } from "@chakra-ui/react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

const Login = lazy(() => import("../pages/Auth/Login"));
const VerifyOTP = lazy(() => import("../pages/Auth/VerifyOTP"));
const ForgotPassword = lazy(() => import("../pages/Auth/ForgotPassword"));
const ResetPassword = lazy(() => import("../pages/Auth/ResetPassword"));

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
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
};

export default AppRoutes;
