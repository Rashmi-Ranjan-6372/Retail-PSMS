import { Button, Flex, Select, Text } from "@chakra-ui/react";
import { paginationStyles as styles } from "../../../styles/components/table";

export default function Pagination({ count, page, pageSize = 10, onChange }) {
  if (!count) return null;
  const totalPages = Math.ceil(count / pageSize);
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, count);

  return (
    <Flex as="nav" aria-label="Table pagination" sx={styles.footer}>
      <Text role="status" sx={styles.summary}>
        Showing {first}–{last} of {count} {count === 1 ? "record" : "records"}
      </Text>
      <Flex sx={styles.controls}>
        <Select aria-label="Rows per page" {...styles.select}
          value={pageSize} onChange={event => onChange(1, Number(event.target.value))}>
          {[10, 25, 50].map(size => <option key={size} value={size}>{size} per page</option>)}
        </Select>
        <Flex sx={styles.navigation}>
          <Button sx={styles.previous} size="sm" type="button"
            onClick={() => onChange(page - 1, pageSize)} isDisabled={page <= 1}>
            Previous
          </Button>
          <Text sx={styles.page}>Page {page} of {totalPages}</Text>
          <Button sx={styles.next} size="sm" type="button"
            onClick={() => onChange(page + 1, pageSize)} isDisabled={page >= totalPages}>
            Next
          </Button>
        </Flex>
      </Flex>
    </Flex>
  );
}
