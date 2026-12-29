import { IconButton, Menu, MenuButton, MenuList, Portal } from "@chakra-ui/react";
import { FaEllipsisV } from "react-icons/fa";
import { colors } from "../../../styles/common/colors";
import { tableActionButton } from "../../../styles/components/buttons/iconButton";
import navbar from "../../../styles/components/layout/navbar";

const modifiers = [
  { name: "flip", options: { padding: 8, fallbackPlacements: ["top-end", "bottom-start", "top-start"] } },
  { name: "preventOverflow", options: { padding: 8, altAxis: true } },
];

const menuStyles = {
  ...navbar.navbarDropdown,
  animation: "none",
  w: "min(calc(208px * var(--layout-scale, 1)), calc(100vw - 16px))",
  maxH: "min(22rem, max(88px, calc(50dvh - 36px)))",
  p: 1.5,
  "& [role='menuitem']": {
    px: 3, py: 2, minH: "38px", rounded: "lg",
    fontSize: "sm", lineHeight: "short", whiteSpace: "normal",
    overflowWrap: "anywhere", textAlign: "start",
  },
  "@media (pointer: coarse)": {
    "& [role='menuitem']": { minH: "44px" },
  },
};

export default function ActionMenu({ label, isDisabled, children }) {
  return (
    <Menu placement="bottom-end" strategy="fixed" gutter={9} modifiers={modifiers} isLazy>
      <MenuButton as={IconButton} icon={<FaEllipsisV />} aria-label={label}
        isDisabled={isDisabled} sx={{
          ...tableActionButton, color: colors.textSecondary,
          "@media (pointer: coarse)": { minW: "42px", w: "42px", h: "42px" },
        }} />
      <Portal>
        <MenuList sx={menuStyles} zIndex="dropdown">{children}</MenuList>
      </Portal>
    </Menu>
  );
}
