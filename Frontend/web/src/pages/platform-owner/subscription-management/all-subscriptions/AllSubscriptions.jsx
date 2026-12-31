import { tableDate } from "../../../../components/common/table/presentation";
import { RefreshButton } from "../../../../components/common/buttons/UtilityButtons";
import ManualRenewal from "../../../shared/subscriptions/ManualRenewal";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Spinner,
  Td,
  Th,
  Thead,
  Tr,
  useToast,
} from "@chakra-ui/react";
import { ConfirmModal, PageNavigation } from "../../../../components/common";
import { SelectInput } from "../../../../components/common/inputs";
import PageHeader from "../../../../components/common/layout/PageHeader";
import SortableHeader from "../shared/components/SortableHeader";
import SubscriptionActions from "../shared/components/SubscriptionActions";
import SubscriptionDashboard from "./components/SubscriptionDashboard";
import SubscriptionTable from "../shared/components/SubscriptionTable";
import useSortableRows from "../shared/hooks/useSortableRows";
import {
  getRetailerSubscriptions,
  suspendRetailerSubscription,
  updateRetailerSubscription,
} from "../shared/subscriptionApi";

const statusColors = { paused: "orange", active: "green", expired: "red", suspended: "gray" };
const money = (value) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(value || 0));

const AllSubscriptions = () => {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [workingId, setWorkingId] = useState(null);
  const [pendingStatusChange, setPendingStatusChange] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try { setRows(await getRetailerSubscriptions()); }
    catch (requestError) { setError(requestError.response?.data?.message || "Unable to load retailer subscriptions."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    let isCurrent = true;
    getRetailerSubscriptions()
      .then((subscriptions) => {
        if (isCurrent) setRows(subscriptions);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(requestError.response?.data?.message || "Unable to load retailer subscriptions.");
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => { isCurrent = false; };
  }, []);
  const filteredRows = useMemo(() => status === "all" ? rows : rows.filter((row) => row.status === status), [rows, status]);
  const { sortedRows, sort, onSort } = useSortableRows(filteredRows, "retailer_name");

  const confirmStatusChange = async () => {
    if (!pendingStatusChange) return;
    const { subscription, action } = pendingStatusChange;
    setWorkingId(subscription.id);
    try {
      if (action === "reactivate") {
        await updateRetailerSubscription(subscription.id, { status: "active" });
      } else {
        await suspendRetailerSubscription(subscription.id);
      }
      toast({
        title: action === "reactivate" ? "Subscription reactivated" : "Subscription suspended",
        status: "success",
        duration: 2500,
      });
      setPendingStatusChange(null);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to suspend this subscription.");
    } finally { setWorkingId(null); }
  };

  return (
    <Box>
      <PageNavigation fallback="/dashboard" />
      <PageHeader title="All Subscriptions" subtitle="Review subscription plans, billing periods, and account status for each retailer." mb={5}>
        <RefreshButton onClick={load} loading={loading} />
      </PageHeader>
      {!loading && <SubscriptionDashboard subscriptions={rows} />}
      {error && <Alert status="error" mb={4}><AlertIcon />{error}</Alert>}
      <Box mb={4} maxW="260px">
        <SelectInput label="Status" size="sm" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="expired">Expired</option>
          <option value="paused">Paused</option>
          <option value="suspended">Suspended</option>
        </SelectInput>
      </Box>
      {loading ? <Box py={12} textAlign="center"><Spinner color="teal.500" /></Box> : (
        <SubscriptionTable rows={sortedRows} header={
            <Thead><Tr>
              <SortableHeader label="Retailer" sortKey="retailer_name" sort={sort} onSort={onSort} />
              <SortableHeader label="Plan" sortKey="plan_name" sort={sort} onSort={onSort} />
              <SortableHeader label="Billing" sortKey="billing_cycle" sort={sort} onSort={onSort} />
              <SortableHeader isNumeric label="Amount" sortKey="amount" sort={sort} onSort={onSort} />
              <SortableHeader label="Start date" sortKey="start_date" sort={sort} onSort={onSort} />
              <SortableHeader label="Expiry date" sortKey="expiry_date" sort={sort} onSort={onSort} />
              <SortableHeader label="Status" sortKey="status" sort={sort} onSort={onSort} />
              <Th>Manual renewal</Th>
              <Th>Actions</Th>
            </Tr></Thead>
        }>
            {visible => <>{visible.map((row) => (
              <Tr key={row.id}>
                <Td fontWeight="600">{row.retailer_name || "Retailer name unavailable"}</Td><Td>{row.plan_name || "—"}</Td><Td textTransform="capitalize">{row.billing_cycle}</Td><Td isNumeric>{money(row.amount)}</Td><Td>{tableDate(row.start_date) || "—"}</Td><Td>{tableDate(row.expiry_date) || "—"}</Td>
                <Td><Badge colorScheme={statusColors[row.status] || "gray"}>{row.status}</Badge></Td>
                <Td>
                  {["active", "expired"].includes(row.status)
                    ? <ManualRenewal subscription={row.id} reload={load} />
                    : "—"}
                </Td>
                <Td textAlign="right">
                  {(row.status === "active" || row.status === "suspended") && (
                    <SubscriptionActions
                      label={row.retailer_name || `Retailer ${row.retailer}`}
                      isActive={row.status === "active"}
                      deactivateLabel="Suspend"
                      onDeactivate={() => setPendingStatusChange({ subscription: row, action: "suspend" })}
                      onReactivate={() => setPendingStatusChange({ subscription: row, action: "reactivate" })}
                    />
                  )}
                </Td>
              </Tr>
            ))}
            {!sortedRows.length && (
              <Tr><Td colSpan={9} textAlign="center">No subscriptions match this status.</Td></Tr>
            )}</>}
        </SubscriptionTable>
      )}
      <ConfirmModal
        isOpen={Boolean(pendingStatusChange)}
        onClose={() => {
          if (!workingId) setPendingStatusChange(null);
        }}
        onConfirm={confirmStatusChange}
        isLoading={Boolean(workingId)}
        isDestructive={pendingStatusChange?.action === "suspend"}
        title={pendingStatusChange?.action === "reactivate" ? "Reactivate Subscription?" : "Suspend Subscription?"}
        message={pendingStatusChange ? `Are you sure you want to ${pendingStatusChange.action} the subscription for ${pendingStatusChange.subscription.retailer_name}?` : ""}
        confirmText={pendingStatusChange?.action === "reactivate" ? "Reactivate" : "Suspend"}
      />
    </Box>
  );
};

export default AllSubscriptions;
