import { searchFilter } from "../../../styles/components/filters";
import SearchInput from "../inputs/SearchInput";

const SearchFilter = ({
  value,
  onChange,
  placeholder = "Search...",
  ...props
}) => {
  return (
    <SearchInput
      sx={searchFilter}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      {...props}
    />
  );
};

export default SearchFilter;
