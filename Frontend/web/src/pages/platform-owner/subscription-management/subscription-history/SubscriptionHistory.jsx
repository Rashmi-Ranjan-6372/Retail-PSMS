import { RefreshButton } from "../../../../components/common/buttons/UtilityButtons";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Spinner,
  Td,
  Thead,
  Tr,
} from "@chakra-ui/react";
import PageHeader from "../../../../components/common/layout/PageHeader";
import PageNavigation from "../../../../components/common/layout/PageNavigation";
import SortableHeader from "../shared/components/SortableHeader";
import SubscriptionTable from "../shared/components/SubscriptionTable";
import useSortableRows from "../shared/hooks/useSortableRows";
import { getSubscriptionPayments } from "../shared/subscriptionApi";

const statusColors = { success: "green", pending: "orange", failed: "red" };
const formatDate = (value) => value ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "—";
const formatCurrency = (value) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(value || 0));

const SubscriptionHistory = () => {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try { setPayments(await getSubscriptionPayments()); }
    catch (requestError) { setError(requestError.response?.data?.message || "Unable to load subscription history."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    let isCurrent = true;
    getSubscriptionPayments()
      .then((history) => {
        if (isCurrent) setPayments(history);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(requestError.response?.data?.message || "Unable to load subscription history.");
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => { isCurrent = false; };
  }, []);
  const { sortedRows, sort, onSort } = useSortableRows(payments, "payment_date", "desc");

  return (
    <Box>
      <PageNavigation fallback="/subscriptions/retailers" />
      <PageHeader title="Subscription History" subtitle="Review recorded subscription payments by retailer, plan, and transaction status." mb={5}>
        <RefreshButton onClick={load} loading={loading} />
      </PageHeader>
      {error && <Alert status="error" mb={4}><AlertIcon />{error}</Alert>}
      {loading ? <Box py={12} textAlign="center"><Spinner color="teal.500" /></Box> : (
        <SubscriptionTable rows={sortedRows} header={
            <Thead><Tr>
              <SortableHeader label="Date" sortKey="payment_date" sort={sort} onSort={onSort} />
              <SortableHeader label="Retailer" sortKey="retailer_name" sort={sort} onSort={onSort} />
              <SortableHeader label="Plan" sortKey="plan_name" sort={sort} onSort={onSort} />
              <SortableHeader isNumeric label="Amount" sortKey="amount" sort={sort} onSort={onSort} />
              <SortableHeader label="Status" sortKey="payment_status" sort={sort} onSort={onSort} />
            </Tr></Thead>
        }>
            {visible => <>{visible.map((payment) => (
              <Tr key={payment.id}>
                <Td>{formatDate(payment.payment_date)}</Td><Td fontWeight="600">{payment.retailer_name || "Retailer name unavailable"}</Td><Td>{payment.plan_name || "—"}</Td><Td isNumeric>{formatCurrency(payment.amount)}</Td>
                <Td><Badge colorScheme={statusColors[payment.payment_status] || "gray"}>{payment.payment_status}</Badge></Td>
              </Tr>
            ))}
            {!sortedRows.length && (
              <Tr><Td colSpan={5} textAlign="center">No subscription payment history is available.</Td></Tr>
            )}</>}
        </SubscriptionTable>
      )}
    </Box>
  );
};

export default SubscriptionHistory;
