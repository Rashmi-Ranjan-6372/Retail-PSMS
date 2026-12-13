import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import {
  Flex,
  Box,
  HStack,
  IconButton,
  Avatar,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  Text,
  Divider,
  useColorMode,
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
import { SelectInput } from "../inputs";
import GlobalSearch from "../search/GlobalSearch";

import navbar from "../../../styles/components/layout/navbar";
import { notificationButton } from "../../../styles/components/buttons";
import NotificationBell from "./NotificationBell";
import { colors } from "../../../styles/common/colors";

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
});

// Keep the one-second timer local so search and menus do not re-render on each tick.
function NavbarClock() {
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

const Navbar = ({ onToggleSidebar, sidebarOpen, notifications }) => {
  const { user, logout } = useAuth();
  const { colorMode, toggleColorMode } = useColorMode();
  const navigate = useNavigate();
  const toast = useToast();
  const [signingOut, setSigningOut] = useState(false);

  const [selectedBranch, setSelectedBranch] = useState("main");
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

      {/* Search */}
      <Box sx={navbar.searchWrapper}>
        <GlobalSearch key={location.key + ":" + userRole + ":" + searchAccount} role={userRole} account={searchAccount} />
      </Box>

      <NavbarClock />

      {/* Right Section */}
      <HStack spacing={{ base: 2, md: 3, xl: 4 }} flexShrink={0}>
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

        {/* Branch Selector */}
        {isSuperAdmin && (
          <Box
            sx={navbar.branchWrapper}
            display={{ base: "none", md: "block" }}
          >
            <SelectInput
              label="Branch"
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              size="sm"
            >
              <option value="main">Main Branch</option>
              <option value="bbsr">Bhubaneswar</option>
              <option value="ctc">Cuttack</option>
              <option value="puri">Puri</option>
              <option value="berhampur">Berhampur</option>
            </SelectInput>
          </Box>
        )}

        <IconButton
          aria-label={`Switch to ${colorMode === "light" ? "dark" : "light"} mode`}
          title={`Switch to ${colorMode === "light" ? "dark" : "light"} mode`}
          icon={colorMode === "light" ? <FaMoon /> : <FaSun />}
          variant="ghost"
          sx={notificationButton}
          onClick={toggleColorMode}
        />

        <NotificationBell notifications={notifications} />

        {/* User Menu */}
        <Menu>
          <MenuButton aria-label="Account menu" cursor="pointer">
            <HStack sx={navbar.userButton} spacing={2}>
              <Avatar size="sm" name={userName} src={profileImage} />

              <Box sx={navbar.userInfo}>
                <Text sx={navbar.userName}>{userName}</Text>

                <Text sx={navbar.userRole}>{roleLabel}</Text>
              </Box>
            </HStack>
          </MenuButton>

          <MenuList sx={navbar.menuList}>
            <Box sx={navbar.profileCard}>
              <Avatar
                size="md"
                name={userName}
                src={profileImage}
                mx="auto"
                mb={3}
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
              onClick={handleLogout}
            >
              Logout
            </MenuItem>
          </MenuList>
        </Menu>
      </HStack>
    </Flex>
  );
};

export default Navbar;
