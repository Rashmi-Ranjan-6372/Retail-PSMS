import {
  IconButton,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Portal,
} from "@chakra-ui/react";
import {
  FaCheckCircle,
  FaCopy,
  FaEdit,
  FaEllipsisV,
  FaEye,
  FaPauseCircle,
} from "react-icons/fa";
import { colors } from "../../../styles/common/colors";
import navbarStyles from "../../../styles/components/layout/navbar";
import { tableActionButton } from "../../../styles/components/buttons/iconButton";

const RecordActions = ({
  record,
  editLabel,
  onView,
  onEdit,
  onCopy,
  onDeactivate,
  onReactivate,
}) => (
  <Menu placement="bottom-end">
    <MenuButton
      as={IconButton}
      icon={<FaEllipsisV />}
      aria-label={`Actions for ${record.name || record.variant_name}`}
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
            onClick={() => onView(record)}
          >
            View details
          </MenuItem>
        )}
        {onCopy && <MenuItem icon={<FaCopy />} sx={navbarStyles.menuItem} onClick={() => onCopy(record)}>
          Copy record
        </MenuItem>}
        {onEdit && (
          <MenuItem
            icon={<FaEdit />}
            sx={navbarStyles.menuItem}
            color={colors.textPrimary}
            onClick={() => onEdit(record)}
          >
            {editLabel}
          </MenuItem>
        )}
        {record.is_active && onDeactivate && (
          <MenuItem
            icon={<FaPauseCircle />}
            sx={navbarStyles.menuItem}
            color={colors.textDanger}
            onClick={() => onDeactivate(record)}
          >
            Deactivate
          </MenuItem>
        )}
        {!record.is_active && onReactivate && (
          <MenuItem
            icon={<FaCheckCircle />}
            sx={navbarStyles.menuItem}
            color={colors.textSuccess}
            onClick={() => onReactivate(record)}
          >
            Reactivate
          </MenuItem>
        )}
      </MenuList>
    </Portal>
  </Menu>
);

export default RecordActions;
