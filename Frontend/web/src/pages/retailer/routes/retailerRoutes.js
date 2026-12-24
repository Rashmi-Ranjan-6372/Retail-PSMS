import { supportMenu } from "../support/menu";
import { expenseMenu } from "../navigation/superAdminSidebar";
import { Navigate } from "react-router-dom";
import { backupMenu, settingsMenu } from "../settings/menu";
import { userMenu } from "../user-management/menu";
import { lazy } from "react";
import { ROLES } from "../../../config/roles";
import { retailerPages } from "../navigation/retailerPages";
import { masterRoutes } from "./masterRoutes.jsx";

import { reportMenu } from "../navigation/adminSidebar";

const MySubscription = lazy(() => import("../../shared/subscriptions/SubscriptionPauses"));
const RetailerSupport = lazy(() => import("../support/RetailerSupport"));
const Expenses = lazy(() => import("../expenses/Expenses"));
const RetailerReports = lazy(() => import("../reports/RetailerReports"));

const Users = lazy(() => import("../user-management/Users"));
const UserActivity = lazy(() => import("../user-management/UserActivity"));
const Branches = lazy(() => import("../branch-management/Branches"));
const BranchDetails = lazy(() => import("../branch-management/BranchDetails"));
const SettingsBackups = lazy(() => import("../settings/SettingsBackups"));
const GeneralSettings = lazy(() => import("../settings/GeneralSettings"));
const EmailSettings = lazy(() => import("../../shared/email/EmailSettings"));
const FinancialYears = lazy(() => import("../financial-years/FinancialYears"));
const RetailerList = lazy(() => import("../management/all-retailers/RetailerList"));
const RetailerDetails = lazy(() => import("../management/all-retailers/RetailerDetails"));
const RetailerAnalytics = lazy(() => import("../management/retailer-analytics/RetailerAnalytics"));

export const retailerRoutes = [
  ...masterRoutes,
  { path: "/subscriptions/mine", component: MySubscription, roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN] },
  { path: supportMenu.children[0].path, component: RetailerSupport, roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN] },
  ...Object.entries({
    "/support": "",
    "/support/create": "?panel=create",
    "/support/contact": "?panel=contact",
    "/support/open-tickets": "?view=active",
    "/support/resolved-tickets": "?view=resolved",
  }).map(([path, query]) => ({
    path, component: Navigate, props: { to: supportMenu.children[0].path + query, replace: true },
    roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN],
  })),
  ...expenseMenu.map(({ path, label, id }) => ({
    path, component: Expenses, props: { section: id, title: label },
    roles: id === "expenses-list" ? [ROLES.ADMIN, ROLES.SUPER_ADMIN] : [ROLES.SUPER_ADMIN],
  })),
  ...reportMenu.map(({ path, label }) => ({
    path, component: RetailerReports,
    props: { section: path.split("/").pop(), title: label },
    roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN],
  })),
  ...userMenu.map(({ path, id }) => ({
    path, component: id === "users-list" ? Users : UserActivity,
    props: { section: id },
    roles: id === "audit-logs" ? [ROLES.SUPER_ADMIN, ROLES.ADMIN] : [ROLES.SUPER_ADMIN],
  })),
  { path: retailerPages.branches.path, component: Branches, roles: [ROLES.SUPER_ADMIN] },
  { path: retailerPages.branches.path + "/:branchId", component: BranchDetails, roles: [ROLES.SUPER_ADMIN] },
  ...settingsMenu.filter(item => ["general-settings", "tax-settings", "system-preferences"].includes(item.id))
    .map(({ path, id }) => ({ path, component: GeneralSettings, props: { section: id }, roles: [ROLES.SUPER_ADMIN] })),
  { path: "/settings/backup/schedule", component: Navigate, props: { to: backupMenu[0].path, replace: true }, roles: [ROLES.SUPER_ADMIN] },
  ...backupMenu.map(({ path, id }) => ({ path, component: SettingsBackups, props: { section: id }, roles: [ROLES.SUPER_ADMIN] })),
  { path: retailerPages.email.path, component: EmailSettings, props: { retailer: true }, roles: [ROLES.SUPER_ADMIN] },
  { path: retailerPages.years.path, component: FinancialYears, roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN] },
  { path: "/retailers", component: RetailerList, roles: [ROLES.PLATFORM_OWNER] },
  { path: "/retailers/create", component: RetailerList, props: { showCreate: true }, roles: [ROLES.PLATFORM_OWNER] },
  { path: "/retailers/statistics", component: RetailerAnalytics, roles: [ROLES.PLATFORM_OWNER] },
  { path: "/retailers/:retailerId", component: RetailerDetails, roles: [ROLES.PLATFORM_OWNER] },
];
