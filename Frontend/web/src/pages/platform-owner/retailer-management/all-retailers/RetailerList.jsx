import { Box, Button, Alert, AlertIcon, Flex } from "@chakra-ui/react";
import { useState } from "react";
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

const RetailerList = () => {
  const [editingRetailer, setEditingRetailer] = useState(null);
  const navigate = useNavigate();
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
  const actions = useRetailerListActions({ retailers, refreshRetailers });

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
            onClick={() => actions.setIsImportOpen(true)}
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

      <RetailerStats stats={stats} />
      <RetailerFilters
        filters={filters}
        onFilterChange={setFilters}
        onReset={resetFilters}
        onCreate={() => navigate("/retailers/create")}
      />

      <Flex justify="space-between" align="center" mb={3} wrap="wrap" gap={2}>
        <Box fontSize="sm" color={colors.textSecondary}>
          {retailers.length} retailer(s) found
        </Box>
      </Flex>

      <RetailerTable
        retailers={retailers}
        loading={loading}
        onView={(retailer) => navigate(`/retailers/${retailer.id}`)}
        onEdit={setEditingRetailer}
        onDeactivate={actions.handleDeactivate}
        onReactivate={actions.handleReactivate}
      />

      <RetailerImportModal
        isOpen={actions.isImportOpen}
        onClose={() => actions.setIsImportOpen(false)}
        onImport={actions.handleImport}
        importing={actions.importing}
      />

      {editingRetailer && (
        <RetailerEditModal
          key={editingRetailer.id}
          retailer={editingRetailer}
          onClose={() => setEditingRetailer(null)}
          onSaved={refreshRetailers}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(actions.pendingStatusChange)}
        onClose={() => {
          if (!actions.statusChangeLoading) actions.setPendingStatusChange(null);
        }}
        onConfirm={actions.handleConfirmStatusChange}
        isLoading={actions.statusChangeLoading}
        isDestructive={actions.pendingStatusChange?.action === "deactivate"}
        title={
          actions.pendingStatusChange?.action === "reactivate"
            ? "Reactivate Retailer?"
            : "Deactivate Retailer?"
        }
        message={
          actions.pendingStatusChange
            ? `Are you sure you want to ${actions.pendingStatusChange.action} ${actions.pendingStatusChange.retailer.name}?`
            : ""
        }
        confirmText={
          actions.pendingStatusChange?.action === "reactivate"
            ? "Reactivate"
            : "Deactivate"
        }
      />
    </Box>
  );
};

export default RetailerList;
