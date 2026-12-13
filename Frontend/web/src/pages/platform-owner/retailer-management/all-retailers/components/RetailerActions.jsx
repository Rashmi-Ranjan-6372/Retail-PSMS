import {
  IconButton,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Portal,
} from "@chakra-ui/react";
import { FaCheckCircle, FaEdit, FaEllipsisV, FaEye, FaPauseCircle } from "react-icons/fa";
import { colors } from "../../../../../styles/common/colors";
import navbarStyles from "../../../../../styles/components/layout/navbar";
import { tableActionButton } from "../../../../../styles/components/buttons/iconButton";

const RetailerActions = ({ retailer, onView, onEdit, onDeactivate, onReactivate }) => (
  <Menu placement="bottom-end">
    <MenuButton
      as={IconButton}
      icon={<FaEllipsisV />}
      aria-label={`Actions for ${retailer.name}`}
      sx={{ ...tableActionButton, color: colors.textSecondary }}
    />
    <Portal>
      <MenuList
        sx={{ ...navbarStyles.menuList, minW: "170px", p: 2 }}
        zIndex="dropdown"
      >
        {onView && (
          <MenuItem
            icon={<FaEye />}
            sx={navbarStyles.menuItem}
            color={colors.textPrimary}
            onClick={() => onView(retailer)}
          >
            View details
          </MenuItem>
        )}
        {onEdit && (
          <MenuItem
            icon={<FaEdit />}
            sx={navbarStyles.menuItem}
            color={colors.textPrimary}
            onClick={() => onEdit(retailer)}
          >
            Edit retailer
          </MenuItem>
        )}
        {retailer.is_active && onDeactivate && (
          <MenuItem
            icon={<FaPauseCircle />}
            sx={navbarStyles.menuItem}
            color={colors.textDanger}
            onClick={() => onDeactivate(retailer)}
          >
            Deactivate
          </MenuItem>
        )}
        {!retailer.is_active && onReactivate && (
          <MenuItem
            icon={<FaCheckCircle />}
            sx={navbarStyles.menuItem}
            color={colors.textSuccess}
            onClick={() => onReactivate(retailer)}
          >
            Reactivate
          </MenuItem>
        )}
      </MenuList>
    </Portal>
  </Menu>
);

export default RetailerActions;
