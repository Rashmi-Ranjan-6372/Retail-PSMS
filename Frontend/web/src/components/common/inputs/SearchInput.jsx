import { InputGroup, InputLeftElement } from "@chakra-ui/react";

import { SearchIcon } from "@chakra-ui/icons";

import TextInput from "./TextInput";

import { searchInput, inputAction } from "../../../styles/components/inputs";

const SearchInput = ({ label = "Search", sx = {}, ...props }) => {
  return (
    <InputGroup>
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
          ...sx,
        }}
      />
    </InputGroup>
  );
};

export default SearchInput;
