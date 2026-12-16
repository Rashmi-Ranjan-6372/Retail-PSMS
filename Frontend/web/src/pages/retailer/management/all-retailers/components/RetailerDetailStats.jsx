import { FaBoxOpen, FaBuilding, FaUsers } from "react-icons/fa";
import { colors } from "../../../../../styles/common/colors";
import DetailStats from "../../../../shared/records/DetailStats";

const createDetailStats = (retailer, branchCount, activeBranchCount, availableStock) => [
  {
    label: "Branches",
    value: `${branchCount}${retailer.max_branches ? ` / ${retailer.max_branches}` : ""}`,
    icon: FaBuilding,
    color: colors.primary,
    tint: colors.mintTint,
  },
  {
    label: "Active branches",
    value: activeBranchCount,
    icon: FaBuilding,
    color: colors.success,
    tint: colors.successBg,
  },
  {
    label: "Users",
    value: `${retailer.current_users ?? 0}${retailer.max_users ? ` / ${retailer.max_users}` : ""}`,
    icon: FaUsers,
    color: colors.violetAccent,
    tint: colors.violetTint,
  },
  {
    label: "Available stock",
    value: availableStock.toLocaleString(),
    icon: FaBoxOpen,
    color: colors.warningDark,
    tint: colors.amberTint,
  },
];

const RetailerDetailStats = ({ retailer, branchCount, activeBranchCount, availableStock }) => (
  <DetailStats stats={createDetailStats(retailer, branchCount, activeBranchCount, availableStock)} />
);

export default RetailerDetailStats;
