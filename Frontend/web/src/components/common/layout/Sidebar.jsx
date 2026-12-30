import Workspace from "../workspace/Workspace";
import { useContext, useMemo, useState } from "react";

import {
  Box,
  Button,
  Flex,
  Icon,
  Text,
  VStack,
  Collapse,
  Spinner,
  Image,
} from "@chakra-ui/react";

import { FaChevronDown } from "react-icons/fa";
import { useNavigate, useLocation } from "react-router-dom";

import useAuth from "../../../hooks/useAuth";
import { SidebarContext } from "../../../config/navigation/useSidebar";



import { navbarWrapper } from "../../../styles/components/layout/navbar";
import sidebar from "../../../styles/components/layout/sidebar";
import { colors } from "../../../styles/common/colors";

// Get a unique ID for every menu
const getMenuId = (menu) => menu.id || menu.path || menu.label;

// Check whether the current route matches a menu path
const isPathActive = (pathname, path) => {
  if (!path) return false;

  return pathname === path || pathname.startsWith(`${path}/`);
};

// Select the most specific matching route so parent paths do not activate
// multiple sibling submenu items (for example, /retailers and
// /retailers/statistics).
const getActiveMenuPath = (menus, pathname) => {
  const matches = [];
  const visit = (items, parentPath = []) => {
    items.forEach((menu) => {
      const menuPath = [...parentPath, getMenuId(menu)];
      if (isPathActive(pathname, menu.path)) {
        matches.push({
          menuPath,
          routeLength: menu.path.length,
          isExact: pathname === menu.path,
        });
      }
      if (menu.children?.length) visit(menu.children, menuPath);
    });
  };

  visit(menus);
  matches.sort(
    (left, right) =>
      right.routeLength - left.routeLength || Number(right.isExact) - Number(left.isExact),
  );
  return matches[0]?.menuPath || null;
};

// Generate default open menu state from current route
const getDefaultOpenState = (menus, pathname) => {
  const activePath = getActiveMenuPath(menus, pathname);

  if (!activePath?.length) {
    return {
      mainMenuId: null,
      subMenus: {},
      activeMenuIds: [],
    };
  }

  const subMenus = {};

  for (let i = 1; i < activePath.length; i++) {
    subMenus[activePath[i - 1]] = activePath[i];
  }

  return {
    mainMenuId: activePath[0],
    subMenus,
    activeMenuIds: activePath,
  };
};

// Menu Item Component
const MenuItem = ({
  item,
  level = 0,
  parentMenuId = null,
  activeMenuIds,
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

  const isActive = activeMenuIds.includes(menuId);

  const handleClick = () => {
    if (item.disabled) return;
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
          position: "relative",
          ...(isActive && !hasChildren && {
            _before: {
              content: '""', position: "absolute", left: 0, top: "20%", h: "60%",
              w: "3px", borderRadius: "full", bg: colors.textAccent,
              animation: "menu-indicator 200ms ease-out",
            },
          }),
          ...(isActive ? sidebar.sidebarActive : sidebar.sidebarInactive),
          pl: {
            base: "8px",
            md: "8px",
            lg: `${level === 0 ? 12 : level * 14 + 12}px`,
            "2xl": `${level === 0 ? 16 : level * 16 + 16}px`,
          },
          cursor: item.disabled ? "not-allowed" : "pointer",
          opacity: item.disabled ? 0.6 : 1,
        }}
        onClick={handleClick}
        role="button"
        title={item.disabled ? `${item.label} (unavailable)` : item.label}
        aria-disabled={item.disabled || undefined}
        tabIndex={item.disabled ? -1 : 0}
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
                color: isActive ? colors.textAccentStrong : colors.textAccent,
              }}
            />
          )}

          <Text
            sx={{
              ...sidebar.sidebarItemText,
              color: isActive ? colors.textAccentStrong : colors.textPrimary,
            }}
          >
            {item.label}
          </Text>
        </Flex>

        {hasChildren && (
          <Icon
            as={FaChevronDown}
            sx={{
              ...sidebar.sidebarChevron,
              transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
              transition: "transform 180ms ease",
              color: isActive ? colors.textAccentStrong : colors.textSecondary,
            }}
          />
        )}
      </Flex>

      {hasChildren && (
        <Collapse in={isOpen} animateOpacity unmountOnExit animatePresenceProps={{ initial: false }}>
          <VStack align="stretch" spacing={1} sx={sidebar.sidebarSubMenu}>
            {item.children.map((child, index) => (
              <MenuItem
                key={getMenuId(child) || index}
                item={child}
                level={level + 1}
                parentMenuId={menuId}
                activeMenuIds={activeMenuIds}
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

const SidebarMenuList = ({ menus, defaultOpenState, navigate }) => {
  const [openedMainMenuId, setOpenedMainMenuId] = useState(
    defaultOpenState.mainMenuId,
  );
  const [openedSubMenus, setOpenedSubMenus] = useState(
    defaultOpenState.subMenus,
  );

  return (
    <VStack align="stretch" spacing={2} data-workspace-menu="" sx={sidebar.sidebarMenu}>
      {menus.map((menu, index) => (
        <MenuItem
          key={getMenuId(menu) || index}
          item={menu}
          level={0}
          activeMenuIds={defaultOpenState.activeMenuIds}
          navigate={navigate}
          openedMainMenuId={openedMainMenuId}
          setOpenedMainMenuId={setOpenedMainMenuId}
          openedSubMenus={openedSubMenus}
          setOpenedSubMenus={setOpenedSubMenus}
        />
      ))}
    </VStack>
  );
};

// Main Sidebar Component
const Sidebar = ({ isOpen = true, onNavigate, branding }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const { role } = useAuth();

  const { menus: sidebarMenus, failed, retry } = useContext(SidebarContext);

  // Get default open state based on current route
  const defaultOpenState = useMemo(
    () => getDefaultOpenState(sidebarMenus ?? [], location.pathname),
    [sidebarMenus, location.pathname],
  );

  return (
    <Box
      id="app-sidebar"
      aria-hidden={!isOpen}
      sx={isOpen ? sidebar.sidebarWrapper : sidebar.sidebarCollapsed}
    >
      {/* Sidebar Header */}
      <Flex sx={{
        ...sidebar.sidebarHeader,
        ...(!branding.showName && { height: navbarWrapper.h, minH: navbarWrapper.minH }),
      }}>
        <Box sx={{
          ...sidebar.sidebarLogoWrapper,
          ...(!branding.showName && { maxW: "52px", maxH: "52px", animation: "none" }),
        }}>
          <Image
            src={branding.logo}
            alt={branding.showName ? "" : branding.name}
            sx={sidebar.sidebarLogoImage}
          />
        </Box>
        {branding.showName && (
          <Text fontSize="sm" fontWeight="700" color={colors.textPrimary}
            maxW="90%" isTruncated title={branding.name}>
            {branding.name}
          </Text>
        )}
      </Flex>

      {/* Sidebar Menu */}
      <Box sx={{
        ...sidebar.sidebarMenuWrapper,
        ...(!branding.showName && { pt: "6px" }),
      }}>
        {failed && <VStack p={2}>
          <Text fontSize="sm">Could not load the menu.</Text>
          <Button size="sm" onClick={retry}>Retry</Button>
        </VStack>}
        {sidebarMenus && <Workspace menus={sidebarMenus} navigate={path => { navigate(path); onNavigate?.(); }} />}
        {sidebarMenus === null ? <Spinner aria-label="Loading menu" /> : <SidebarMenuList
          key={`${role}:${location.pathname}`}
          menus={sidebarMenus}
          defaultOpenState={defaultOpenState}
          navigate={path => {
            navigate(path);
            onNavigate?.();
          }}
        />}
      </Box>
    </Box>
  );
};

export default Sidebar;
