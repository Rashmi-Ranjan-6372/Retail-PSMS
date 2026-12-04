import { useState } from "react";
import { InputGroup, InputRightElement, IconButton } from "@chakra-ui/react";
import { ViewIcon, ViewOffIcon } from "@chakra-ui/icons";

import TextInput from "./TextInput";

import { passwordInput, inputAction } from "../../../styles/components/inputs";

const PasswordInput = ({ sx = {}, isDisabled = false, ...props }) => {
  const [show, setShow] = useState(false);

  return (
    <InputGroup>
      <TextInput
        {...props}
        type={show ? "text" : "password"}
        isDisabled={isDisabled}
        sx={{
          ...passwordInput,
          ...sx,
        }}
      />

      <InputRightElement h="100%">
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
      </InputRightElement>
    </InputGroup>
  );
};

export default PasswordInput;
