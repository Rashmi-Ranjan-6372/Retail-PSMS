import { Box, Flex, Heading, Text } from "@chakra-ui/react";
import dashboard from "../../../styles/components/layout/dashboard";
import { pageHeaderActions } from "../../../styles/components/layout/pageHeader";

const PageHeader = ({ title, titleAction, subtitle, children, actions, mb }) => {
  const heading = <Heading sx={dashboard.dashboardTitle}>{title}</Heading>;
  return (
    <Flex
      sx={{ ...dashboard.dashboardHeader, mb: mb ?? dashboard.dashboardHeader.mb }}
      justify="space-between"
      align="center"
      wrap="wrap"
      gap={4}
    >
      <Box minW={0} maxW="100%" overflowWrap="anywhere">
        {titleAction ? (
          <Flex align="center" gap={3} wrap="wrap">
            {heading}
            {titleAction}
          </Flex>
        ) : heading}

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
