import BaseCard from "./BaseCard";
import { modalCard } from "../../../styles/components/cards";

const ModalCard = ({ sx = {}, ...props }) => {
  return <BaseCard styles={modalCard} sx={sx} {...props} />;
};

export default ModalCard;
