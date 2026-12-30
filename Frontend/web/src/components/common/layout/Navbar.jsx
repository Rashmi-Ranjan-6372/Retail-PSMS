import { flushSync } from "react-dom";
import { Fragment, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import {
  Flex,
  Box,
  HStack,
  IconButton,
  Avatar,
  Image,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  Portal,
  Text,
  Divider,
  useColorMode,
  useMediaQuery,
  useToast,
} from "@chakra-ui/react";

import {
  FaSignOutAlt,
  FaUserEdit,
  FaGlobe,
  FaCalendarAlt,
  FaClock,
  FaMoon,
  FaSun,
  FaBars,
} from "react-icons/fa";

import useAuth from "../../../hooks/useAuth";
import BranchDropdown from "../../../pages/retailer/branch-management/BranchDropdown";
import GlobalSearch from "../search/GlobalSearch";

import navbar from "../../../styles/components/layout/navbar";
import { breakpoints } from "../../../styles/common/spacing";
import { notificationButton } from "../../../styles/components/buttons";
import NotificationBell from "./NotificationBell";
import Calculator from "../calculator/Calculator";
import { ConfirmModal } from "../modal";
import { colors } from "../../../styles/common/colors";

function clockFormatters(timeZone) {
  try {
    return {
      dateFormatter: new Intl.DateTimeFormat("en-IN", { timeZone, weekday: "short", day: "2-digit", month: "short", year: "numeric" }),
      timeFormatter: new Intl.DateTimeFormat("en-IN", { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }),
    };
  } catch {
    return clockFormatters(undefined);
  }
}

// Keep the one-second timer local so search and menus do not re-render on each tick.
function NavbarClock({ timeZone }) {
  const { dateFormatter, timeFormatter } = useMemo(() => clockFormatters(timeZone), [timeZone]);
  const [currentDateTime, setCurrentDateTime] = useState(() => new Date());

  // Live Date and Time
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentDateTime(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  return (
    <HStack
      spacing={3}
      sx={navbar.dateTimePill}
      display={{ base: "none", "2xl": "flex" }}
    >
      <HStack spacing={2}>
        <FaCalendarAlt color={colors.textAccent} />

        <Text
          fontSize="sm"
          fontWeight="600"
          color={colors.textSecondary}
          whiteSpace="nowrap"
        >
          {dateFormatter.format(currentDateTime)}
        </Text>
      </HStack>

      <Divider orientation="vertical" height="22px" />

      <HStack spacing={2}>
        <FaClock color={colors.textAccent} />

        <Text
          fontSize="sm"
          fontWeight="700"
          color={colors.textAccent}
          whiteSpace="nowrap"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {timeFormatter.format(currentDateTime)}
        </Text>
      </HStack>
    </HStack>
  );
}

const Navbar = ({ onToggleSidebar, sidebarOpen, notifications, branding }) => {
  const { user, logout } = useAuth();
  const { colorMode, toggleColorMode } = useColorMode();
  const navigate = useNavigate();
  const toast = useToast();
  const [signingOut, setSigningOut] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [showClock] = useMediaQuery(`(min-width: ${breakpoints["2xl"]})`, { ssr: false });

  const userRole = user?.role?.toLowerCase() || "";

  const isPlatformOwner =
    userRole === "platform_owner" || user?.is_superuser === true;

  const isSuperAdmin = userRole === "superadmin";

  const userName =
    user?.name || user?.full_name || user?.username || "Administrator";

  const userEmail = user?.email || "";
  const searchAccount = user?.id ?? user?.username ?? userEmail;
  const location = useLocation();
  const profileImage = user?.profile_image || "";

  const roleLabel = isPlatformOwner
    ? "Platform Owner"
    : isSuperAdmin
      ? "Retailer Admin"
      : userRole
        ? userRole
            .replace(/_/g, " ")
            .replace(/\b\w/g, (char) => char.toUpperCase())
        : "User";

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    const confirmed = await logout();
    if (!confirmed) toast({ status: "warning", title: "Signed out locally. Server logout could not be confirmed." });
    navigate("/login", { replace: true });
  };

  return (
    <Flex
      sx={navbar.navbarWrapper}
      justify="space-between"
      align="center"
      width="100%"
      minWidth={0}
    >
      <HStack spacing={{ base: 1, md: 2 }} flexShrink={0}>
        <IconButton
          aria-label="Toggle sidebar"
          title="Toggle sidebar"
          aria-expanded={sidebarOpen}
          aria-controls={sidebarOpen ? "app-sidebar" : undefined}
          icon={<FaBars />}
          variant="ghost"
          sx={notificationButton}
          flexShrink={0}
          onClick={onToggleSidebar}
        />
        {!sidebarOpen && (
          <Image src={branding.logo} alt={branding.name} title={branding.name}
            boxSize={{ base: "28px", md: "36px" }} objectFit="contain"
            bg="white" borderRadius="lg" p="3px" />
        )}
      </HStack>

      {/* Search */}
      <Box sx={navbar.searchWrapper}>
        <GlobalSearch key={location.key + ":" + userRole + ":" + searchAccount} role={userRole} account={searchAccount} />
      </Box>

      {showClock && <NavbarClock timeZone={branding.timezone} />}

      {/* Right Section */}
      <HStack spacing={{ base: 1, sm: 2, md: 3, xl: 4 }} flexShrink={0}>
        {/* Platform Owner */}
        {isPlatformOwner && (
          <HStack
            spacing={2}
            sx={navbar.platformPill}
            display={{ base: "none", xl: "flex" }}
          >
            <FaGlobe />

            <Text fontSize="sm" fontWeight="600">
              Platform
            </Text>
          </HStack>
        )}

        <Fragment key={`account-tools:${searchAccount}`}>
          {isSuperAdmin && (
            <BranchDropdown assignedId={user.branch} assignedName={branding.branchName} />
          )}
          <Calculator />
        </Fragment>

        <IconButton
          aria-label={`Switch to ${colorMode === "light" ? "dark" : "light"} mode`}
          title={`Switch to ${colorMode === "light" ? "dark" : "light"} mode`}
          icon={colorMode === "light" ? <FaMoon /> : <FaSun />}
          variant="ghost"
          sx={notificationButton}
          onClick={() => {
            if (document.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
              document.startViewTransition(() => flushSync(toggleColorMode));
            } else {
              toggleColorMode();
            }
          }}
        />

        <NotificationBell notifications={notifications} />

        {/* User Menu */}
        <Menu placement="bottom-end">
          <MenuButton aria-label="Account menu" cursor="pointer">
            <HStack sx={{ ...navbar.userButton, px: { base: 0, sm: 3 } }} spacing={2}>
              <Avatar size="sm" name={userName} src={profileImage} />

              <Box sx={navbar.userInfo}>
                <Text sx={navbar.userName}>{userName}</Text>

                <Text sx={navbar.userRole}>{roleLabel}</Text>
              </Box>
            </HStack>
          </MenuButton>

          <Portal>
          <MenuList sx={navbar.navbarDropdown}>
            <Box sx={navbar.profileCard}>
              <Avatar
                size="sm"
                name={userName}
                src={profileImage}
                mx="auto"
                mb={2}
              />

              <Text sx={navbar.userName} textAlign="center">
                {userName}
              </Text>

              <Text sx={navbar.userRole} textAlign="center">
                {userEmail}
              </Text>

              <Text
                fontSize="xs"
                color="teal.600"
                fontWeight="600"
                textAlign="center"
                mt={1}
              >
                {roleLabel}
              </Text>
            </Box>

            <Divider sx={navbar.divider} />

            <MenuItem as={Link} to="/account/profile" icon={<FaUserEdit />} sx={navbar.menuItem}>
              My Profile
            </MenuItem>

            <Divider sx={navbar.divider} />

            <MenuItem
              icon={<FaSignOutAlt />}
              sx={navbar.logoutItem}
              isDisabled={signingOut}
              onClick={() => setConfirmLogout(true)}
            >
              Logout
            </MenuItem>
          </MenuList>
          </Portal>
        </Menu>
      </HStack>
      {confirmLogout && (
        <ConfirmModal
          isOpen
          title="Log out?"
          message="Are you sure you want to log out on this device?"
          confirmText="Log out"
          isDestructive
          isLoading={signingOut}
          onClose={() => {
            if (!signingOut) setConfirmLogout(false);
          }}
          onConfirm={handleLogout}
        />
      )}
    </Flex>
  );
};

export default Navbar;
