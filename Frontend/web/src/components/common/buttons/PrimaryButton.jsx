import BaseButton from "./BaseButton";
import { primaryButton } from "../../../styles/components/buttons";

const PrimaryButton = ({ children, sx, ...props }) => {
  return (
    <BaseButton styles={primaryButton} sx={sx} {...props}>
      {children}
    </BaseButton>
  );
};

export default PrimaryButton;
