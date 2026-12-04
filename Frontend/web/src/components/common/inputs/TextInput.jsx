import BaseInput from "./BaseInput";
import { textInput } from "../../../styles/components/inputs";

const TextInput = ({ sx = {}, ...props }) => {
  return <BaseInput styles={textInput} sx={sx} {...props} />;
};

export default TextInput;
