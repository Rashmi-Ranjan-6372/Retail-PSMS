import BaseCard from "./BaseCard";
import { formCard } from "../../../styles/components/cards";

const FormCard = ({ sx = {}, ...props }) => {
  return <BaseCard styles={formCard} sx={sx} {...props} />;
};

export default FormCard;
