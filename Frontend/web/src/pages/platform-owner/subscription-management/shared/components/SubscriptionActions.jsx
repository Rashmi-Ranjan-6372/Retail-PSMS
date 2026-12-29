import ActionMenu from "../../../../../components/common/table/ActionMenu";
import {
  MenuItem,
} from "@chakra-ui/react";
import { FaCheckCircle, FaEdit, FaPauseCircle } from "react-icons/fa";
import navbarStyles from "../../../../../styles/components/layout/navbar";
import { colors } from "../../../../../styles/common/colors";

const SubscriptionActions = ({
  label,
  isActive,
  onEdit,
  onDeactivate,
  onReactivate,
  deactivateLabel = "Deactivate",
}) => (
  <ActionMenu label={`Actions for ${label}`}>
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
  </ActionMenu>
);

export default SubscriptionActions;
