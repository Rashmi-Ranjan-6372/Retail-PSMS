import { Box, Text } from "@chakra-ui/react";
import { stockLevelStyles, stockTrack } from "../../../styles/components/table";

export default function StockLevel({ available, total, low, children }) {
  const percent = total ? Math.min(100, available * 100 / total) : 0;
  const description = available + " of " + total + " units available for sale";
  const styles = stockLevelStyles(available, low);
  return (
    <Box minW="6rem" title={description}>
      <Text sx={styles.amount}>
        {available.toLocaleString("en-IN")}
        {children}
      </Text>
      <Box sx={stockTrack} role="meter" aria-label="Available for sale"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} aria-valuetext={description}>
        <Box sx={styles.fill} w={percent + "%"} />
      </Box>
    </Box>
  );
}
