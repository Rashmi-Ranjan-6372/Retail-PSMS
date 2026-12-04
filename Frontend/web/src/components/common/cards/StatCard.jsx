import BaseCard from "./BaseCard";
import { statCard } from "../../../styles/components/cards";

const StatCard = ({ sx = {}, ...props }) => {
  return <BaseCard styles={statCard} sx={sx} {...props} />;
};

export default StatCard;
