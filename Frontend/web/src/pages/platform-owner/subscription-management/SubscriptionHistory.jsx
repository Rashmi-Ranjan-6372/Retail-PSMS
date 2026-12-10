import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Button,
  Spinner,
  Tbody,
  Td,
  Thead,
  Tr,
} from "@chakra-ui/react";
import PageHeader from "../../../components/common/layout/PageHeader";
import PageNavigation from "../../../components/common/layout/PageNavigation";
import SortableHeader from "./components/SortableHeader";
import SubscriptionTable from "./components/SubscriptionTable";
import useSortableRows from "./hooks/useSortableRows";
import { getSubscriptionPayments } from "./subscriptionApi";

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
        <Button variant="outline" onClick={load} isLoading={loading}>Refresh</Button>
      </PageHeader>
      {error && <Alert status="error" mb={4}><AlertIcon />{error}</Alert>}
      {loading ? <Box py={12} textAlign="center"><Spinner color="teal.500" /></Box> : (
        <SubscriptionTable>
            <Thead><Tr>
              <SortableHeader label="Date" sortKey="payment_date" sort={sort} onSort={onSort} />
              <SortableHeader label="Retailer" sortKey="retailer_name" sort={sort} onSort={onSort} />
              <SortableHeader label="Plan" sortKey="plan_name" sort={sort} onSort={onSort} />
              <SortableHeader label="Amount" sortKey="amount" sort={sort} onSort={onSort} />
              <SortableHeader label="Status" sortKey="payment_status" sort={sort} onSort={onSort} />
              <SortableHeader label="Transaction ID" sortKey="transaction_id" sort={sort} onSort={onSort} />
            </Tr></Thead>
            <Tbody>{sortedRows.map((payment) => (
              <Tr key={payment.id}>
                <Td>{formatDate(payment.payment_date)}</Td><Td fontWeight="600">{payment.retailer_name || `Retailer #${payment.retailer}`}</Td><Td>{payment.plan_name || "—"}</Td><Td>{formatCurrency(payment.amount)}</Td>
                <Td><Badge colorScheme={statusColors[payment.payment_status] || "gray"}>{payment.payment_status}</Badge></Td><Td>{payment.transaction_id || "—"}</Td>
              </Tr>
            ))}
            {!sortedRows.length && (
              <Tr><Td colSpan={6} textAlign="center">No subscription payment history is available.</Td></Tr>
            )}</Tbody>
        </SubscriptionTable>
      )}
    </Box>
  );
};

export default SubscriptionHistory;
