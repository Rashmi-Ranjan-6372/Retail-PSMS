import { FaBell, FaCalendarAlt, FaCog, FaEnvelope, FaMapMarkedAlt } from "react-icons/fa";

export const retailerPages = {
  branches: { path: "/branches", label: "Branches", icon: FaMapMarkedAlt, description: "Manage branch locations and contacts" },
  general: { path: "/settings/general", label: "General Settings", icon: FaCog, description: "Logo, currency and time zone" },
  email: { path: "/email-config/retailers", label: "Email", icon: FaEnvelope, description: "Configure and test email delivery" },
  years: { path: "/settings/financial-years", label: "Financial Years", icon: FaCalendarAlt, description: "Manage accounting periods" },
  notifications: { path: "/notifications", label: "Notifications", icon: FaBell, description: "Review recent updates" },
};
