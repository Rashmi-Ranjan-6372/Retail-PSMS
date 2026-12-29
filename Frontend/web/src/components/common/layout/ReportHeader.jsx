import { Box, Flex, Heading, Text } from "@chakra-ui/react";
import dashboard from "../../../styles/components/layout/dashboard";

// Use the available content width so opening the sidebar also reflows the toolbar.
export default function ReportHeader({ title, subtitle, children }) {
  return (
    <Box sx={{ containerType: "inline-size" }} mb={title ? dashboard.dashboardHeader.mb : 4}>
      <Flex gap={3} align="start" sx={{
        flexDirection: "column",
        "@container (min-width: 680px)": { flexDirection: "row" },
      }}>
        <Box flex="1 1 auto" minW={0} overflowWrap="anywhere">
          {title && <Heading sx={dashboard.dashboardTitle}>{title}</Heading>}
          {subtitle && <Text sx={dashboard.dashboardSubtitle}>{subtitle}</Text>}
        </Box>
        {children && (
          <Flex gap={2} ml="auto" flexShrink={0} maxW="100%" justify="end" sx={{
            "& > button": { w: "144px", px: 2, fontSize: "sm" },
            "& > button:last-of-type": { w: "112px" },
            "@container (max-width: 459px)": {
              width: "100%", gap: 1,
              "& > button, & > button:last-of-type": {
                flex: "1 1 auto", minW: 0, w: "auto", px: 1, fontSize: "xs", whiteSpace: "normal",
              },
              "& .chakra-button__icon": { display: "none" },
            },
          }}>
            {children}
          </Flex>
        )}
      </Flex>
    </Box>
  );
}
