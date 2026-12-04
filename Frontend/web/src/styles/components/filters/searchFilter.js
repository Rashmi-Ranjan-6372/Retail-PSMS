import { InputGroup, InputLeftElement } from "@chakra-ui/react";
import { SearchIcon } from "@chakra-ui/icons";

import {
  searchWrapper,
  searchIcon,
} from "../../../styles/components/layout/navbar";

import { searchFilter } from "../../../styles/components/filters";
import TextInput from "../inputs/TextInput";

const SearchFilter = ({
  value,
  onChange,
  placeholder = "Search...",
  sx = {},
  ...props
}) => {
  return (
    <InputGroup sx={searchWrapper}>
      <InputLeftElement pointerEvents="none">
        <SearchIcon sx={searchIcon} />
      </InputLeftElement>

      <TextInput
        sx={{ ...searchFilter, ...sx }}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        {...props}
      />
    </InputGroup>
  );
};

export default SearchFilter;