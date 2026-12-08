import React, { useMemo, useState, useEffect } from "react";

import {
  Box,
  Flex,
  Icon,
  Text,
  VStack,
  Collapse,
  Image,
} from "@chakra-ui/react";

import { FaChevronDown, FaChevronUp } from "react-icons/fa";
import { useNavigate, useLocation } from "react-router-dom";

import useAuth from "../../../hooks/useAuth";
import { getSidebarByRole } from "../../../config/navigation";

import DefaultLogo from "../../../assets/pharmacy-icons/pharmacy-logo.svg";

import sidebar from "../../../styles/components/layout/sidebar";
import { colors } from "../../../styles/common/colors";

// Get a unique ID for every menu
const getMenuId = (menu) => menu.id || menu.path || menu.label;

// Check whether the current route matches a menu path
const isPathActive = (pathname, path) => {
  if (!path) return false;

  return pathname === path || pathname.startsWith(`${path}/`);
};

// Check whether a menu or any of its children is active
const hasActiveChild = (menu, pathname) => {
  if (!menu.children?.length) return false;

  return menu.children.some((child) => {
    return (
      isPathActive(pathname, child.path) || hasActiveChild(child, pathname)
    );
  });
};

// Check whether a menu is active
const isMenuActive = (menu, pathname) => {
  return isPathActive(pathname, menu.path) || hasActiveChild(menu, pathname);
};

// Find the complete menu path containing the current route
const getActiveMenuPath = (menus, pathname) => {
  for (const menu of menus) {
    const menuId = getMenuId(menu);

    if (menu.children?.length) {
      const childPath = getActiveMenuPath(menu.children, pathname);

      if (childPath) {
        return [menuId, ...childPath];
      }
    }

    if (isPathActive(pathname, menu.path)) {
      return [menuId];
    }
  }

  return null;
};

// Generate default open menu state from current route
const getDefaultOpenState = (menus, pathname) => {
  const activePath = getActiveMenuPath(menus, pathname);

  if (!activePath?.length) {
    return {
      mainMenuId: null,
      subMenus: {},
    };
  }

  const subMenus = {};

  for (let i = 1; i < activePath.length; i++) {
    subMenus[activePath[i - 1]] = activePath[i];
  }

  return {
    mainMenuId: activePath[0],
    subMenus,
  };
};

// Menu Item Component
const MenuItem = ({
  item,
  level = 0,
  parentMenuId = null,
  pathname,
  navigate,
  openedMainMenuId,
  setOpenedMainMenuId,
  openedSubMenus,
  setOpenedSubMenus,
}) => {
  const hasChildren = item.children?.length > 0;

  const menuId = getMenuId(item);

  // Main menu uses one state variable.
  // Nested menus use one open item per parent.
  const isOpen =
    level === 0
      ? openedMainMenuId === menuId
      : openedSubMenus[parentMenuId] === menuId;

  const isActive = isMenuActive(item, pathname);

  const handleClick = () => {
    if (hasChildren) {
      if (level === 0) {
        // Only ONE main menu can be open at a time
        setOpenedMainMenuId((previousId) =>
          previousId === menuId ? null : menuId,
        );
      } else {
        // Only ONE submenu can be open under the same parent
        setOpenedSubMenus((previousMenus) => {
          const updatedMenus = { ...previousMenus };

          if (updatedMenus[parentMenuId] === menuId) {
            delete updatedMenus[parentMenuId];
          } else {
            updatedMenus[parentMenuId] = menuId;
          }

          return updatedMenus;
        });
      }
    } else if (item.path) {
      navigate(item.path);
    }
  };

  return (
    <Box>
      <Flex
        sx={{
          ...sidebar.sidebarItem,
          ...(isActive ? sidebar.sidebarActive : sidebar.sidebarInactive),
          pl: `${level === 0 ? 18 : level * 20 + 18}px`,
          cursor: "pointer",
        }}
        onClick={handleClick}
        role="button"
        tabIndex={0}
        aria-expanded={hasChildren ? isOpen : undefined}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            handleClick();
          }
        }}
      >
        <Flex sx={sidebar.sidebarItemContent}>
          {item.icon && (
            <Icon
              as={item.icon}
              sx={{
                ...sidebar.sidebarIcon,
                color: isActive ? colors.white : colors.primary,
              }}
            />
          )}

          <Text
            sx={{
              ...sidebar.sidebarItemText,
              color: isActive ? colors.white : colors.textPrimary,
            }}
          >
            {item.label}
          </Text>
        </Flex>

        {hasChildren && (
          <Icon
            as={isOpen ? FaChevronUp : FaChevronDown}
            sx={{
              ...sidebar.sidebarChevron,
              color: isActive ? colors.white : colors.textSecondary,
            }}
          />
        )}
      </Flex>

      {hasChildren && (
        <Collapse in={isOpen} animateOpacity>
          <VStack align="stretch" spacing={1} sx={sidebar.sidebarSubMenu}>
            {item.children.map((child, index) => (
              <MenuItem
                key={getMenuId(child) || index}
                item={child}
                level={level + 1}
                parentMenuId={menuId}
                pathname={pathname}
                navigate={navigate}
                openedMainMenuId={openedMainMenuId}
                setOpenedMainMenuId={setOpenedMainMenuId}
                openedSubMenus={openedSubMenus}
                setOpenedSubMenus={setOpenedSubMenus}
              />
            ))}
          </VStack>
        </Collapse>
      )}
    </Box>
  );
};

// Main Sidebar Component
const Sidebar = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const { role, user } = useAuth();

  // Get role-based sidebar menus
  const sidebarMenus = useMemo(() => {
    if (!role) return [];

    return getSidebarByRole(role);
  }, [role]);

  // Get default open state based on current route
  const defaultOpenState = useMemo(
    () => getDefaultOpenState(sidebarMenus, location.pathname),
    [sidebarMenus, location.pathname],
  );

  // Only one main menu ID is stored
  const [openedMainMenuId, setOpenedMainMenuId] = useState(
    defaultOpenState.mainMenuId,
  );

  // Nested menu state
  const [openedSubMenus, setOpenedSubMenus] = useState(
    defaultOpenState.subMenus,
  );

  // Update menus when route changes
  useEffect(() => {
    setOpenedMainMenuId(defaultOpenState.mainMenuId);
    setOpenedSubMenus(defaultOpenState.subMenus);
  }, [defaultOpenState]);

  // Company logo fallback
  const logo =
    user?.company_logo || user?.logo || user?.organization?.logo || DefaultLogo;

  return (
    <Box sx={sidebar.sidebarWrapper}>
      {/* Sidebar Header */}
      <Flex sx={sidebar.sidebarHeader}>
        <Box sx={sidebar.sidebarLogoWrapper}>
          <Image
            src={logo}
            alt="Company Logo"
            fallbackSrc={DefaultLogo}
            sx={sidebar.sidebarLogoImage}
          />
        </Box>
      </Flex>

      {/* Sidebar Menu */}
      <Box sx={sidebar.sidebarMenuWrapper}>
        <VStack align="stretch" spacing={2} sx={sidebar.sidebarMenu}>
          {sidebarMenus.map((menu, index) => (
            <MenuItem
              key={getMenuId(menu) || index}
              item={menu}
              level={0}
              pathname={location.pathname}
              navigate={navigate}
              openedMainMenuId={openedMainMenuId}
              setOpenedMainMenuId={setOpenedMainMenuId}
              openedSubMenus={openedSubMenus}
              setOpenedSubMenus={setOpenedSubMenus}
            />
          ))}
        </VStack>
      </Box>
    </Box>
  );
};

export default Sidebar;
