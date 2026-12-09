import BaseButton from "./BaseButton";
import { accentButton } from "../../../styles/components/buttons";

const AccentButton = ({ children, sx, ...props }) => (
  <BaseButton styles={accentButton} sx={sx} {...props}>
    {children}
  </BaseButton>
);

export default AccentButton;
