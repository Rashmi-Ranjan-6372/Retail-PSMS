import { useState } from "react";
import { IconButton } from "@chakra-ui/react";
import { ViewIcon, ViewOffIcon } from "@chakra-ui/icons";

import TextInput from "./TextInput";
import { passwordInput, inputAction } from "../../../styles/components/inputs";

const PasswordInput = ({ sx = {}, isDisabled = false, ...props }) => {
  const [show, setShow] = useState(false);

  return (
    <TextInput
      {...props}
      type={show ? "text" : "password"}
      isDisabled={isDisabled}
      sx={{ ...passwordInput, ...sx }}
      endAction={
        <IconButton
          type="button"
          variant="ghost"
          size="sm"
          icon={show ? <ViewOffIcon /> : <ViewIcon />}
          onClick={() => setShow((prev) => !prev)}
          sx={inputAction}
          aria-label={show ? "Hide password" : "Show password"}
          isDisabled={isDisabled}
        />
      }
    />
  );
};

export default PasswordInput;
