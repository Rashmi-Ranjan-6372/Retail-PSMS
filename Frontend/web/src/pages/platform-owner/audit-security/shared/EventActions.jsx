import { IconButton, Menu, MenuButton, MenuItem, MenuList, Portal } from "@chakra-ui/react";
import { FaEllipsisV, FaEye } from "react-icons/fa";
import { colors } from "../../../../styles/common/colors";
import navbarStyles from "../../../../styles/components/layout/navbar";
import { tableActionButton } from "../../../../styles/components/buttons/iconButton";

export default function EventActions({ row, onView }) {
  return (
    <Menu placement="bottom-end">
      <MenuButton as={IconButton} icon={<FaEllipsisV />} aria-label={`Actions for ${row.event}`}
        sx={{ ...tableActionButton, color: colors.textSecondary }} />
      <Portal>
        <MenuList sx={{ ...navbarStyles.menuList, minW: "170px", p: 2 }} zIndex="dropdown">
          <MenuItem icon={<FaEye />} sx={navbarStyles.menuItem} color={colors.textPrimary}
            onClick={() => onView(row)}>View details</MenuItem>
        </MenuList>
      </Portal>
    </Menu>
  );
}
