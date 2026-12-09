import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Flex,
  Box,
  HStack,
  Input,
  InputGroup,
  InputLeftElement,
  IconButton,
  Avatar,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  Text,
  Select,
  Divider,
  useColorMode,
} from "@chakra-ui/react";

import {
  FaBell,
  FaSearch,
  FaUser,
  FaCog,
  FaSignOutAlt,
  FaKey,
  FaGlobe,
  FaStore,
  FaCalendarAlt,
  FaClock,
  FaMoon,
  FaSun,
  FaBars,
} from "react-icons/fa";

import useAuth from "../../../hooks/useAuth";

import navbar from "../../../styles/components/layout/navbar";
import { searchInput, selectInput } from "../../../styles/components/inputs";
import { notificationButton } from "../../../styles/components/buttons";
import { notificationBadge } from "../../../styles/components/badges";
import { colors } from "../../../styles/common/colors";

const Navbar = ({ onToggleSidebar }) => {
  const { user, logout } = useAuth();
  const { colorMode, toggleColorMode } = useColorMode();
  const navigate = useNavigate();

  const [selectedBranch, setSelectedBranch] = useState("main");
  const [currentDateTime, setCurrentDateTime] = useState(new Date());

  // Live Date and Time
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentDateTime(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const formattedDate = new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(currentDateTime);

  const formattedTime = new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(currentDateTime);

  const userRole = user?.role?.toLowerCase() || "";

  const isPlatformOwner =
    userRole === "platform_owner" || user?.is_superuser === true;

  const isSuperAdmin = userRole === "superadmin";

  const userName =
    user?.name || user?.full_name || user?.username || "Administrator";

  const userEmail = user?.email || "";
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
    await logout();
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
        aria-controls="app-sidebar"
        icon={<FaBars />}
        variant="ghost"
        sx={notificationButton}
        flexShrink={0}
        onClick={onToggleSidebar}
      />

      {/* Search */}
      <Box sx={navbar.searchWrapper} flex="1" minWidth={0} maxWidth="470px">
        <InputGroup>
          <InputLeftElement pointerEvents="none">
            <FaSearch />
          </InputLeftElement>

          <Input
            sx={searchInput}
            placeholder={
              isPlatformOwner
                ? "Search retailers, subscriptions, users..."
                : "Search products, invoices, customers..."
            }
          />
        </InputGroup>
      </Box>

      {/* Date and Time */}
      <HStack
        spacing={3}
        sx={navbar.dateTimePill}
        display={{ base: "none", "2xl": "flex" }}
      >
        <HStack spacing={2}>
          <FaCalendarAlt color={colors.primary} />

          <Text
            fontSize="sm"
            fontWeight="600"
            color={colors.textSecondary}
            whiteSpace="nowrap"
          >
            {formattedDate}
          </Text>
        </HStack>

        <Divider orientation="vertical" height="22px" />

        <HStack spacing={2}>
          <FaClock color={colors.primary} />

          <Text
            fontSize="sm"
            fontWeight="700"
            color={colors.primary}
            whiteSpace="nowrap"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {formattedTime}
          </Text>
        </HStack>
      </HStack>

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
            <Select
              sx={selectInput}
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              size="sm"
              aria-label="Select branch"
            >
              <option value="main">Main Branch</option>
              <option value="bbsr">Bhubaneswar</option>
              <option value="ctc">Cuttack</option>
              <option value="puri">Puri</option>
              <option value="berhampur">Berhampur</option>
            </Select>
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

        {/* Notifications */}
        <Box sx={navbar.notificationWrapper}>
          <IconButton
            aria-label="Notifications"
            icon={<FaBell />}
            variant="ghost"
            sx={notificationButton}
            onClick={() => navigate("/notifications")}
          />

          <Box sx={notificationBadge}>5</Box>
        </Box>

        {/* User Menu */}
        <Menu>
          <MenuButton as={Box} cursor="pointer">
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

            <MenuItem
              icon={<FaUser />}
              sx={navbar.menuItem}
              onClick={() => navigate("/account/profile")}
            >
              My Profile
            </MenuItem>

            {isPlatformOwner && (
              <MenuItem
                icon={<FaStore />}
                sx={navbar.menuItem}
                onClick={() => navigate("/retailers")}
              >
                Manage Retailers
              </MenuItem>
            )}

            <MenuItem
              icon={<FaCog />}
              sx={navbar.menuItem}
              onClick={() =>
                navigate(isPlatformOwner ? "/settings/platform" : "/settings")
              }
            >
              {isPlatformOwner ? "Platform Settings" : "Settings"}
            </MenuItem>

            <MenuItem
              icon={<FaKey />}
              sx={navbar.menuItem}
              onClick={() => navigate("/account/change-password")}
            >
              Change Password
            </MenuItem>

            <Divider sx={navbar.divider} />

            <MenuItem
              icon={<FaSignOutAlt />}
              sx={navbar.logoutItem}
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
