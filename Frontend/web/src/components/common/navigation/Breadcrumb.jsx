import { notificationPages } from "../../../pages/shared/notifications/pages";
import { supportMenu } from "../../../pages/retailer/support/menu";
import { inventoryMenu, purchaseMenu, salesMenu, reportMenu } from "../../../pages/retailer/navigation/adminSidebar";
import { settingsMenu, backupMenu, backups } from "../../../pages/retailer/settings/menu";
import useAuth from "../../../hooks/useAuth";
import { ROLES } from "../../../config/roles";
import { userMenu, retailerAuditMenu } from "../../../pages/retailer/user-management/menu";
import { masterMenu } from "../../../pages/retailer/navigation/superAdminSidebar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  Text,
} from "@chakra-ui/react";
import { ChevronRightIcon } from "@chakra-ui/icons";
import { accountMenu } from "../../../pages/shared/account/menu";
import communication from "../../../pages/platform-owner/communication-center/submenu";
import settings from "../../../pages/platform-owner/system-settings/submenu";
import supportCenter from "../../../pages/platform-owner/support-center/submenu";
import platformReports from "../../../pages/platform-owner/platform-reports/submenu";
import { Link, useLocation } from "react-router-dom";

import {
  breadcrumb as breadcrumbStyles,
  breadcrumbHome,
  breadcrumbLink,
  breadcrumbCurrent,
} from "../../../styles/components/layout";

const sectionLandingPaths = {
  support: "/support/dashboard",
  audit: "/audit/logs",
  retailers: "/retailers",
  subscriptions: "/subscriptions/retailers",
  backups: "/backups/operations",
};

const auditLabels = {
  audit: "Audit & Security",
  logs: "Audit Logs",
  "login-logs": "Login History",
  sessions: "User Sessions",
};

const Breadcrumbs = ({ mb = 6 }) => {
  const location = useLocation();
  const { role } = useAuth();

  const group = [
    ["Account", accountMenu],
    ["Notifications", notificationPages],
    ["Masters", masterMenu],
    ...(role === ROLES.SUPER_ADMIN ? [["Audit & Security", retailerAuditMenu]] : []),
    ["User Management", userMenu],
    ["Settings", settingsMenu],
    [backups.label, backupMenu],
    ["Communication Center", communication],
    ["System Settings", settings],
    ["Support", supportMenu.children],
    ["Subscriptions", [{ path: "/subscriptions/mine", label: "My Subscription" }]],
    ["Support Center", supportCenter],
    ["Platform Reports", platformReports],
    ["Reports", reportMenu],
    ["Inventory", inventoryMenu],
    ["Purchases", purchaseMenu],
    ["Sales", salesMenu],
  ].find(([, items]) => items.some(item => item.path === location.pathname));
  const current = group?.[1].find(item => item.path === location.pathname);
  const segments = location.pathname.split("/").filter(Boolean);
  if (current === notificationPages[0]) segments.push("inbox");
  const pathnames = group?.[1] === backupMenu ? segments.slice(1) : segments;

  return (
    <Breadcrumb
      minW={0} maxW="100%" sx={{ "& ol": { flexWrap: "wrap", rowGap: 1 } }}
      spacing={breadcrumbStyles.spacing}
      separator={<ChevronRightIcon sx={{ color: breadcrumbStyles.separator }} />}
      mb={mb}
    >
      <BreadcrumbItem>
        <BreadcrumbLink
          as={Link}
          to="/dashboard"
          sx={breadcrumbHome}
        >
          Home
        </BreadcrumbLink>
      </BreadcrumbItem>

      {pathnames.map((segment, index) => {
        const route = group && index === 0 ? group[1][0].path : index === 0 && sectionLandingPaths[segment]
          ? sectionLandingPaths[segment]
          : `/${pathnames.slice(0, index + 1).join("/")}`;

        const isCurrent = index === pathnames.length - 1;

        const label = group ? (isCurrent ? current.label : group[0]) : (pathnames[0] === "audit" && auditLabels[segment]) || (/^\d+$/.test(segment)
          ? (pathnames[0] === "branches" ? "Branch Details" : "Retailer Details")
          : segment
              .replace(/-/g, " ")
              .replace(/\b\w/g, (char) => char.toUpperCase()));

        return (
          <BreadcrumbItem key={`${index}-${route}`} isCurrentPage={isCurrent}>
            {isCurrent ? (
              <Text sx={breadcrumbCurrent}>
                {label}
              </Text>
            ) : (
              <BreadcrumbLink as={Link} to={route} sx={breadcrumbLink}>
                {label}
              </BreadcrumbLink>
            )}
          </BreadcrumbItem>
        );
      })}
    </Breadcrumb>
  );
};

export default Breadcrumbs;
