import {
  IconButton,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Portal,
} from "@chakra-ui/react";
import { FaCheckCircle, FaEllipsisV, FaEdit, FaPauseCircle } from "react-icons/fa";
import navbarStyles from "../../../../../styles/components/layout/navbar";
import { tableActionButton } from "../../../../../styles/components/buttons/iconButton";
import { colors } from "../../../../../styles/common/colors";

const SubscriptionActions = ({
  label,
  isActive,
  onEdit,
  onDeactivate,
  onReactivate,
  deactivateLabel = "Deactivate",
}) => (
  <Menu placement="bottom-end">
    <MenuButton
      as={IconButton}
      icon={<FaEllipsisV />}
      aria-label={`Actions for ${label}`}
      sx={{ ...tableActionButton, color: colors.textSecondary }}
    />
    <Portal>
      <MenuList sx={{ ...navbarStyles.menuList, minW: "170px", p: 2 }} zIndex="dropdown">
        {onEdit && (
          <MenuItem icon={<FaEdit />} sx={navbarStyles.menuItem} onClick={onEdit}>
            Edit
          </MenuItem>
        )}
        {isActive && onDeactivate && (
          <MenuItem
            icon={<FaPauseCircle />}
            sx={navbarStyles.menuItem}
            color={colors.danger}
            onClick={onDeactivate}
          >
            {deactivateLabel}
          </MenuItem>
        )}
        {!isActive && onReactivate && (
          <MenuItem
            icon={<FaCheckCircle />}
            sx={navbarStyles.menuItem}
            color={colors.success}
            onClick={onReactivate}
          >
            Reactivate
          </MenuItem>
        )}
      </MenuList>
    </Portal>
  </Menu>
);

export default SubscriptionActions;
