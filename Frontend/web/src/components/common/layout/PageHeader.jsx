import { Box, Flex, Heading, Text } from "@chakra-ui/react";
import dashboard from "../../../styles/components/layout/dashboard";
import { pageHeaderActions } from "../../../styles/components/layout/pageHeader";

const PageHeader = ({ title, subtitle, children, actions, mb }) => {
  return (
    <Flex
      sx={dashboard.dashboardHeader}
      mb={mb}
      justify="space-between"
      align="center"
      wrap="wrap"
      gap={4}
    >
      <Box minW={0} maxW="100%" overflowWrap="anywhere">
        <Heading sx={dashboard.dashboardTitle}>{title}</Heading>

        {subtitle && <Text sx={dashboard.dashboardSubtitle}>{subtitle}</Text>}
      </Box>

      {(actions || children) && (
        <Flex sx={pageHeaderActions}>
          {actions}
          {children}
        </Flex>
      )}
    </Flex>
  );
};

export default PageHeader;
