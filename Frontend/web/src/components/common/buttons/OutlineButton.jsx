import BaseButton from "./BaseButton";
import { outlineButton } from "../../../styles/components/buttons";

const OutlineButton = ({ children, sx, ...props }) => {
  return (
    <BaseButton styles={outlineButton} sx={sx} {...props}>
      {children}
    </BaseButton>
  );
};

export default OutlineButton;
