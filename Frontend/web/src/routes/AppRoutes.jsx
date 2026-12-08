import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import Login from "../pages/Auth/Login";
import VerifyOTP from "../pages/Auth/VerifyOTP";
import ForgotPassword from "../pages/Auth/ForgotPassword";
import ResetPassword from "../pages/Auth/ResetPassword";

import Dashboard from "../pages/Dashboard/Dashboard";

import RetailerList from "../pages/platform-owner/retailers/RetailerList";
import RetailerCreate from "../pages/platform-owner/retailers/RetailerCreate";

import ProtectedRoute from "./ProtectedRoute";

import { Layout } from "../components/common/layout";

const AppRoutes = () => {
  return (
    <BrowserRouter>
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
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
};

export default AppRoutes;
