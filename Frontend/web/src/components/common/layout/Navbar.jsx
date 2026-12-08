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
} from "react-icons/fa";

import useAuth from "../../../hooks/useAuth";

import navbar from "../../../styles/components/layout/navbar";
import { searchInput } from "../../../styles/components/inputs";
import { notificationButton } from "../../../styles/components/buttons";
import { notificationBadge } from "../../../styles/components/badges";

const Navbar = () => {
  const { user, logout } = useAuth();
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
      gap={3}
      width="100%"
      minWidth={0}
    >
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
        px={3}
        py={2}
        border="1px solid"
        borderColor="gray.200"
        borderRadius="lg"
        bg="white"
        flexShrink={0}
        display={{ base: "none", md: "flex" }}
      >
        <HStack spacing={2}>
          <FaCalendarAlt color="#0F766E" />

          <Text
            fontSize="sm"
            fontWeight="600"
            color="gray.700"
            whiteSpace="nowrap"
          >
            {formattedDate}
          </Text>
        </HStack>

        <Divider orientation="vertical" height="22px" />

        <HStack spacing={2}>
          <FaClock color="#0F766E" />

          <Text
            fontSize="sm"
            fontWeight="700"
            color="#0F766E"
            whiteSpace="nowrap"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {formattedTime}
          </Text>
        </HStack>
      </HStack>

      {/* Right Section */}
      <HStack spacing={{ base: 2, md: 4 }} flexShrink={0}>
        {/* Platform Owner */}
        {isPlatformOwner && (
          <HStack
            spacing={2}
            px={3}
            py={2}
            borderRadius="md"
            bg="teal.50"
            color="teal.700"
            whiteSpace="nowrap"
            display={{ base: "none", sm: "flex" }}
          >
            <FaGlobe />

            <Text fontSize="sm" fontWeight="600">
              Platform
            </Text>
          </HStack>
        )}

        {/* Branch Selector */}
        {isSuperAdmin && (
          <Box sx={navbar.branchWrapper}>
            <Select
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
