import {
  Box,
  Button,
  Alert,
  AlertIcon,
  Flex,
  useToast,
} from "@chakra-ui/react";

import { FaRedo } from "react-icons/fa";

import { PageHeader } from "../../../components/common";

import RetailerStats from "./components/RetailerStats";
import RetailerFilters from "./components/RetailerFilters";
import RetailerTable from "./components/RetailerTable";

import useRetailers from "./hooks/useRetailers";

import {
  deactivateRetailer,
  reactivateRetailer,
} from "../../../services/platform-owner/retailerAPI";

const RetailerList = () => {
  const toast = useToast();

  const {
    retailers,
    loading,
    refreshing,
    error,
    filters,
    stats,
    setFilters,
    resetFilters,
    refreshRetailers,
  } = useRetailers();

  const handleDeactivate = async (retailer) => {
    const confirmed = window.confirm(
      `Are you sure you want to deactivate ${retailer.name}?`,
    );

    if (!confirmed) return;

    try {
      await deactivateRetailer(retailer.id);

      toast({
        title: "Retailer deactivated",
        description: `${retailer.name} has been deactivated successfully.`,
        status: "success",
        duration: 3000,
        isClosable: true,
      });

      await refreshRetailers();
    } catch (err) {
      toast({
        title: "Deactivation failed",
        description:
          err?.response?.data?.message ||
          err?.response?.data?.error ||
          "Unable to deactivate retailer.",
        status: "error",
        duration: 4000,
        isClosable: true,
      });
    }
  };

  const handleReactivate = async (retailer) => {
    const confirmed = window.confirm(
      `Are you sure you want to reactivate ${retailer.name}?`,
    );

    if (!confirmed) return;

    try {
      await reactivateRetailer(retailer.id);

      toast({
        title: "Retailer reactivated",
        description: `${retailer.name} has been reactivated successfully.`,
        status: "success",
        duration: 3000,
        isClosable: true,
      });

      await refreshRetailers();
    } catch (err) {
      toast({
        title: "Reactivation failed",
        description:
          err?.response?.data?.message ||
          err?.response?.data?.error ||
          "Unable to reactivate retailer.",
        status: "error",
        duration: 4000,
        isClosable: true,
      });
    }
  };

  return (
    <Box>
      <PageHeader
        title="All Retailers"
        subtitle="Manage retailers, subscriptions, users and branches."
      >
        <Button
          leftIcon={<FaRedo />}
          variant="outline"
          colorScheme="teal"
          onClick={refreshRetailers}
          isLoading={refreshing}
        >
          Refresh
        </Button>
      </PageHeader>

      {error && (
        <Alert status="error" borderRadius="md" mb={5}>
          <AlertIcon />
          {error}
        </Alert>
      )}

      <RetailerStats stats={stats} />

      <RetailerFilters
        filters={filters}
        onFilterChange={setFilters}
        onReset={resetFilters}
      />

      <Flex justify="space-between" align="center" mb={3} wrap="wrap" gap={2}>
        <Box fontSize="sm" color="gray.600">
          {retailers.length} retailer(s) found
        </Box>
      </Flex>

      <RetailerTable
        retailers={retailers}
        loading={loading}
        onDeactivate={handleDeactivate}
        onReactivate={handleReactivate}
      />
    </Box>
  );
};

export default RetailerList;
