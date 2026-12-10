import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  Text,
} from "@chakra-ui/react";
import { ChevronRightIcon } from "@chakra-ui/icons";
import { Link, useLocation } from "react-router-dom";

import {
  breadcrumb as breadcrumbStyles,
  breadcrumbHome,
  breadcrumbLink,
  breadcrumbCurrent,
} from "../../../styles/components/layout";

const sectionLandingPaths = {
  retailers: "/retailers",
  subscriptions: "/subscriptions/retailers",
  backups: "/backups/operations",
};

const Breadcrumbs = ({ mb = 6 }) => {
  const location = useLocation();

  const pathnames = location.pathname.split("/").filter(Boolean);

  return (
    <Breadcrumb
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
        const route = index === 0 && sectionLandingPaths[segment]
          ? sectionLandingPaths[segment]
          : `/${pathnames.slice(0, index + 1).join("/")}`;

        const isCurrent = index === pathnames.length - 1;

        const label = /^\d+$/.test(segment)
          ? "Retailer Details"
          : segment
              .replace(/-/g, " ")
              .replace(/\b\w/g, (char) => char.toUpperCase());

        return (
          <BreadcrumbItem key={route} isCurrentPage={isCurrent}>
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
