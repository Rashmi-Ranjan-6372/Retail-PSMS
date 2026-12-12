import { useParams } from "react-router-dom";
import {
  Alert,
  AlertIcon,
  Box,
  Flex,
  Spinner,
  Stack,
  useToast,
} from "@chakra-ui/react";
import { PageHeader, PageNavigation } from "../../../../components/common";
import { colors } from "../../../../styles/common/colors";
import RetailerDetailStats from "./components/RetailerDetailStats";
import RetailerInformationCard from "./components/RetailerInformationCard";
import RetailerBranchesStockTable from "./components/RetailerBranchesStockTable";
import RetailerDangerZone from "./components/RetailerDangerZone";
import useRetailerDetails from "./hooks/useRetailerDetails";

const RetailerDetails = () => {
  const { retailerId } = useParams();
  const toast = useToast();
  const {
    retailer,
    branchRows,
    users,
    loading,
    error,
    loadDetails,
    branchCount,
    activeBranchCount,
    availableStock,
  } = useRetailerDetails(retailerId);

  const copyRetailerEmail = async () => {
    if (!retailer?.email) return;
    try {
      await navigator.clipboard.writeText(retailer.email);
      toast({
        position: "top-right",
        title: "Email copied",
        status: "success",
        duration: 1800,
        isClosable: true,
      });
    } catch {
      toast({
        position: "top-right",
        title: "Could not copy email",
        description: "Please copy the email address manually.",
        status: "error",
        duration: 2500,
        isClosable: true,
      });
    }
  };

  if (loading) {
    return (
      <Box>
        <PageNavigation fallback="/retailers" />
        <Flex minH="40vh" justify="center" align="center">
          <Spinner color={colors.primary} size="xl" />
        </Flex>
      </Box>
    );
  }

  if (error || !retailer) {
    return (
      <Stack spacing={4}>
        <PageNavigation fallback="/retailers" />
        <Alert status="error" borderRadius="xl">
          <AlertIcon />
          {error || "Retailer details could not be found."}
        </Alert>
      </Stack>
    );
  }

  return (
    <Box>
      <PageNavigation fallback="/retailers" />
      <PageHeader
        title={retailer.name}
        subtitle="Retailer account, branch, user, and inventory overview."
      />

      <RetailerDetailStats
        retailer={retailer}
        branchCount={branchCount}
        activeBranchCount={activeBranchCount}
        availableStock={availableStock}
      />
      <RetailerInformationCard
        retailer={retailer}
        onCopyEmail={copyRetailerEmail}
      />
      <RetailerBranchesStockTable
        branches={branchRows}
        usersAvailable={users !== null}
        onRefresh={loadDetails}
        loading={loading}
      />
      {retailer.is_active === false && <RetailerDangerZone retailer={retailer} />}
    </Box>
  );
};

export default RetailerDetails;
