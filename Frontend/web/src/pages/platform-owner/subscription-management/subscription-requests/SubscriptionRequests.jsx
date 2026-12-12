import { Alert, AlertIcon, Box, Heading, Text, VStack } from "@chakra-ui/react";
import PageHeader from "../../../../components/common/layout/PageHeader";
import PageNavigation from "../../../../components/common/layout/PageNavigation";

const SubscriptionRequests = () => (
  <Box>
    <PageNavigation fallback="/subscriptions/retailers" />
    <PageHeader
      title="Subscription Requests"
      subtitle="Review retailer requests for subscription changes."
      mb={5}
    />
    <VStack
      align="stretch"
      spacing={3}
      maxW="760px"
      p={{ base: 5, md: 7 }}
      bg="white"
      borderWidth="1px"
      borderColor="gray.200"
      borderRadius="xl"
    >
      <Heading size="sm">Request inbox is not connected</Heading>
      <Text color="gray.600">
        The backend does not currently provide a subscription request list or
        approval endpoint. No requests can be displayed or actioned here yet.
      </Text>
      <Alert status="info" borderRadius="md">
        <AlertIcon />
        A request API and approval workflow are needed to enable this page.
      </Alert>
    </VStack>
  </Box>
);

export default SubscriptionRequests;
