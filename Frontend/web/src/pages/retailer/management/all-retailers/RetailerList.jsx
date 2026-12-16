import { useCallback } from "react";
import { Box, Button, Alert, AlertIcon, Flex, Spinner } from "@chakra-ui/react";
import useRetailerModal from "./hooks/useRetailerModal";
import { FaFileExport, FaFileImport, FaRedo } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { ConfirmModal, PageHeader, PageNavigation } from "../../../../components/common";
import { colors } from "../../../../styles/common/colors";
import RetailerFilters from "./components/RetailerFilters";
import RetailerImportModal from "./components/RetailerImportModal";
import RetailerEditModal from "./components/RetailerEditModal";
import RetailerStats from "./components/RetailerStats";
import RetailerTable from "./components/RetailerTable";
import useRetailerListActions from "./hooks/useRetailerListActions";
import useRetailers from "./hooks/useRetailers";
import RetailerCreate from "./RetailerCreate";

const RetailerList = ({ showCreate = false }) => {
  const modal = useRetailerModal(showCreate);
  const isStatusChange = ["deactivate", "reactivate"].includes(modal.action);
  const reactivating = modal.action === "reactivate";
  const navigate = useNavigate();
  const viewRetailer = useCallback(
    (retailer) => navigate(`/retailers/${retailer.id}`),
    [navigate],
  );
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
  const actions = useRetailerListActions({ retailers, refreshRetailers, modal });

  const closeCreate = () => {
    if (showCreate) navigate("/retailers", { replace: true });
  };

  return (
    <Box>
      <PageNavigation />
      <PageHeader
        title="All Retailers"
        subtitle="Manage retailers, subscriptions, users and branches."
      >
        <Flex gap={3} wrap="wrap" justify={{ base: "flex-start", lg: "flex-end" }}>
          <Button
            leftIcon={<FaFileImport />}
            variant="outline"
            colorScheme="teal"
            onClick={() => modal.open("import")}
          >
            Import CSV
          </Button>
          <Button
            leftIcon={<FaFileExport />}
            variant="outline"
            colorScheme="teal"
            onClick={actions.handleExport}
            isDisabled={!retailers.length}
          >
            Export CSV
          </Button>
          <Button
            leftIcon={<FaRedo />}
            variant="outline"
            colorScheme="teal"
            onClick={refreshRetailers}
            isDisabled={loading}
            isLoading={refreshing}
          >
            Refresh
          </Button>
        </Flex>
      </PageHeader>

      {error && (
        <Alert status="error" borderRadius="md" mb={5}>
          <AlertIcon />
          {error}
        </Alert>
      )}

      <RetailerStats stats={stats} loading={loading} />
      <RetailerFilters
        filters={filters}
        onFilterChange={setFilters}
        onReset={resetFilters}
        onCreate={() => modal.open("create")}
      />

      <Flex role="status" align="center" gap={2} mb={3} fontSize="sm" color={colors.textSecondary}>
        {(loading || refreshing) && <Spinner size="sm" color={colors.textAccent} aria-hidden="true" />}
        {loading ? "Loading retailers…" : refreshing ? "Refreshing retailers…" : `${retailers.length} retailer(s) found`}
      </Flex>

      <RetailerTable
        retailers={retailers}
        loading={loading}
        onView={viewRetailer}
        onOpenModal={modal.open}
      />

      {/* Keep the current filters and table mounted while creating a retailer. */}
      {modal.action === "create" && (
        <RetailerCreate
          modal={modal}
          onClose={() => {
            if (modal.cancel()) closeCreate();
          }}
          onCreated={() => {
            closeCreate();
            refreshRetailers();
          }}
        />
      )}

      {modal.action === "import" && (
        <RetailerImportModal
          isOpen
          onClose={modal.cancel}
          onImport={actions.handleImport}
          importing={modal.saving}
        />
      )}

      {modal.action === "edit" && (
        <RetailerEditModal modal={modal} onSaved={refreshRetailers} />
      )}

      <ConfirmModal
        isOpen={isStatusChange}
        onClose={modal.cancel}
        onConfirm={actions.handleConfirmStatusChange}
        isLoading={isStatusChange && modal.saving}
        isDestructive={!reactivating}
        title={reactivating ? "Reactivate Retailer?" : "Deactivate Retailer?"}
        message={isStatusChange
          ? `Are you sure you want to ${modal.action} ${modal.retailer.name}?`
          : ""}
        confirmText={reactivating ? "Reactivate" : "Deactivate"}
      />
    </Box>
  );
};

export default RetailerList;
