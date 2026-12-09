import { Flex, Button, Text } from "@chakra-ui/react";

import {
  tablePagination,
  tablePaginationButton,
  tablePaginationText,
} from "../../../styles/components/table";

import {
  primaryButton,
  secondaryButton,
} from "../../../styles/components/buttons";

const Pagination = ({ page = 1, totalPages = 1, onPageChange }) => {
  return (
    <Flex sx={tablePagination}>
      <Button
        sx={{ ...secondaryButton, ...tablePaginationButton }}
        size="sm"
        onClick={() => onPageChange(page - 1)}
        isDisabled={page <= 1}
      >
        Previous
      </Button>

      <Text sx={tablePaginationText}>
        Page {page} of {totalPages}
      </Text>

      <Button
        sx={{ ...primaryButton, ...tablePaginationButton }}
        size="sm"
        onClick={() => onPageChange(page + 1)}
        isDisabled={page >= totalPages}
      >
        Next
      </Button>
    </Flex>
  );
};

export default Pagination;
