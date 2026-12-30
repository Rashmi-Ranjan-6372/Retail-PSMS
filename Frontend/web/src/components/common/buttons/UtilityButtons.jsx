import { Button, Icon } from "@chakra-ui/react";
import { spin } from "../../../styles/common/animations";
import { useState } from "react";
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

export function RefreshButton({ loading, isDisabled, onClick, children = "Refresh", ...props }) {
  const [clicks, setClicks] = useState(0);
  const icon = (
    <Icon
      key={clicks}
      as={FiRefreshCw}
      sx={{
        "@media (prefers-reduced-motion: no-preference)": {
          animation: loading || clicks ? `${spin} 700ms linear` : "none",
          animationIterationCount: loading ? "infinite" : 1,
        },
      }}
    />
  );
  return (
    <UtilityButton
      icon={icon}
      isDisabled={loading || isDisabled}
      aria-busy={!!loading}
      onClick={event => {
        setClicks(count => count + 1);
        onClick?.(event);
      }}
      {...props}
    >
      {children}
    </UtilityButton>
  );
}

export function ResetButton({ children = "Reset Filters", ...props }) {
  return <UtilityButton icon={<FiRotateCcw />} {...props}>{children}</UtilityButton>;
}
