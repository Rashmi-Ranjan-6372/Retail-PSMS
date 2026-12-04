import { InputGroup, InputLeftElement } from "@chakra-ui/react";

import { SearchIcon } from "@chakra-ui/icons";

import TextInput from "./TextInput";

import { searchInput, inputAction } from "../../../styles/components/inputs";

const SearchInput = ({ sx = {}, ...props }) => {
  return (
    <InputGroup>
      <InputLeftElement pointerEvents="none" h="100%">
        <SearchIcon sx={inputAction} />
      </InputLeftElement>

      <TextInput
        {...props}
        sx={{
          ...searchInput,
          pl: "40px",
          ...sx,
        }}
      />
    </InputGroup>
  );
};

export default SearchInput;
