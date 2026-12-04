import BaseCard from "./BaseCard";
import { profileCard } from "../../../styles/components/cards";

const ProfileCard = ({ sx = {}, ...props }) => {
  return <BaseCard styles={profileCard} sx={sx} {...props} />;
};

export default ProfileCard;
