import ActionMenu from "../../../../components/common/table/ActionMenu";
import { MenuItem } from "@chakra-ui/react";
import { FaEye } from "react-icons/fa";
import { colors } from "../../../../styles/common/colors";
import navbarStyles from "../../../../styles/components/layout/navbar";

export default function EventActions({ row, onView }) {
  return (
    <ActionMenu label={`Actions for ${row.event}`}>
      <MenuItem icon={<FaEye />} sx={navbarStyles.menuItem} color={colors.textPrimary}
        onClick={() => onView(row)}>View details</MenuItem>
    </ActionMenu>
  );
}
