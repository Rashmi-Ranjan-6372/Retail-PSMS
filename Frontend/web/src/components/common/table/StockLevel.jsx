import { Text } from "@chakra-ui/react";
import { stockLevelStyles } from "../../../styles/components/table";

export default function StockLevel({ available, total, low, children }) {
  const description = available + " of " + total + " units available for sale";
  return (
    <Text title={description} sx={stockLevelStyles(available, low)}>
      {available.toLocaleString("en-IN")}
      {children}
    </Text>
  );
}
