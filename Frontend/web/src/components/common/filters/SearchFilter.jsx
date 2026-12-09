import { InputGroup, InputLeftElement } from "@chakra-ui/react";
import { SearchIcon } from "@chakra-ui/icons";

import { searchFilter } from "../../../styles/components/filters";
import { colors } from "../../../styles/common/colors";

import TextInput from "../inputs/TextInput";

const SearchFilter = ({
  value,
  onChange,
  placeholder = "Search...",
  ...props
}) => {
  return (
    <InputGroup width="100%" minW="0">
      <InputLeftElement pointerEvents="none" h="42px" color={colors.textMuted}>
        <SearchIcon />
      </InputLeftElement>

      <TextInput
        sx={searchFilter}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        {...props}
      />
    </InputGroup>
  );
};

export default SearchFilter;
