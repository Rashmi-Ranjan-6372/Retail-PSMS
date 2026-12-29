import { Button } from "@chakra-ui/react";
import { FiRefreshCw, FiRotateCcw } from "react-icons/fi";

function UtilityButton({ icon, children, ...props }) {
  return (
    <Button
      type="button"
      variant="outline"
      colorScheme="teal"
      leftIcon={icon}
      h="40px"
      px={4}
      rounded="lg"
      fontSize={{ base: "xs", sm: "sm" }}
      fontWeight="semibold"
      iconSpacing={2}
      {...props}
    >
      {children}
    </Button>
  );
}

export function RefreshButton({ loading, children = "Refresh", ...props }) {
  return (
    <UtilityButton icon={<FiRefreshCw />} isLoading={loading} {...props}>
      {children}
    </UtilityButton>
  );
}

export function ResetButton({ children = "Reset Filters", ...props }) {
  return <UtilityButton icon={<FiRotateCcw />} {...props}>{children}</UtilityButton>;
}
