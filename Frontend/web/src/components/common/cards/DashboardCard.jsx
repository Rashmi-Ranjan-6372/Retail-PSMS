import BaseCard from "./BaseCard";
import { dashboardCard } from "../../../styles/components/cards";

const DashboardCard = ({ sx = {}, ...props }) => {
  return <BaseCard styles={dashboardCard} sx={sx} {...props} />;
};

export default DashboardCard;
