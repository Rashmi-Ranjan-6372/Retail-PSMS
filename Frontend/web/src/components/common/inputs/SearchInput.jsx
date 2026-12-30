import { useRef } from "react";
import { IconButton, InputGroup, InputLeftElement, InputRightElement } from "@chakra-ui/react";

import { CloseIcon, SearchIcon } from "@chakra-ui/icons";

import TextInput from "./TextInput";

import { searchInput, inputAction } from "../../../styles/components/inputs";

const SearchInput = ({ label = "Search", sx = {}, clearable = true, ...props }) => {
  const group = useRef(null);
  function clear() {
    const input = group.current.querySelector("input");
    input.focus();
    input.setRangeText("", 0, input.value.length);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  return (
    <InputGroup ref={group} className="psms-search">
      <InputLeftElement pointerEvents="none" h="100%">
        <SearchIcon sx={inputAction} />
      </InputLeftElement>

      <TextInput
        label={label}
        labelOffset="42px"
        {...props}
        sx={{
          ...searchInput,
          pl: "40px",
          pr: "40px",
          ...sx,
        }}
      />
      {clearable && Boolean(props.value) && !props.isReadOnly && !props.readOnly && (
        <InputRightElement h="100%">
          <IconButton aria-label="Clear search" type="button" size="xs" variant="ghost"
            isDisabled={props.isDisabled || props.disabled} icon={<CloseIcon />} onClick={clear} />
        </InputRightElement>
      )}
    </InputGroup>
  );
};

export default SearchInput;
