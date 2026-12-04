import BaseButton from "./BaseButton";
import { secondaryButton } from "../../../styles/components/buttons";

const SecondaryButton = ({ children, sx, ...props }) => {
  return (
    <BaseButton styles={secondaryButton} sx={sx} {...props}>
      {children}
    </BaseButton>
  );
};

export default SecondaryButton;
