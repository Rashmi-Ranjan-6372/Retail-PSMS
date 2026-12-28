import { useEffect, useState } from "react";
import { Alert, Button, Stack, Text, useToast } from "@chakra-ui/react";
import { AppModal, SelectInput } from "../../../components/common";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";

export default function ManualRenewal({ subscription, reload }) {
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState(null);
  const [cycle, setCycle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const { signal } = controller;
    api.get(ENDPOINTS.SUBSCRIPTION_PAUSES, { params: { subscription }, signal })
      .then(({ data }) => {
        if (signal.aborted) return;
        const plan = data.summary;
        if (plan.current || !["active", "expired"].includes(plan.status)) {
          setError("Resolve any pause or suspension before renewing.");
          return;
        }
        setSummary(plan);
        setCycle(plan.billing);
      })
      .catch(() => {
        if (!signal.aborted) setError("Could not load this subscription. Please try again.");
      });
    return () => controller.abort();
  }, [open, subscription]);

  async function renew() {
    if (!summary || busy) return;
    setBusy(true);
    try {
      await api.post(ENDPOINTS.SUBSCRIPTION_PAUSES, {
        subscription, action: "manual_renew", billing_cycle: cycle, expected_expiry: summary.expiry,
      });
      toast({ title: "Subscription renewed", status: "success" });
      setOpen(false);
      reload();
    } catch (err) {
      const data = err.response?.data;
      setError(data?.detail || data?.[0] || "Renewal could not be confirmed. Refresh the subscription.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Button size="sm" colorScheme="teal" onClick={() => {
      setSummary(null);
      setError("");
      setOpen(true);
    }}>Renew</Button>
    {open && <AppModal isOpen title="Manual renewal" onClose={() => !busy && setOpen(false)}
      footer={<>
        <Button mr={3} isDisabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
        <Button colorScheme="teal" isLoading={busy} isDisabled={!summary || !!error} onClick={renew}>Confirm renewal</Button>
      </>}>
      <Stack spacing={4}>
        {error && <Alert status="error">{error}</Alert>}
        {!summary && !error && <Text>Loading subscription…</Text>}
        {summary && <>
          <Text fontWeight="bold">{summary.retailer} · {summary.plan}</Text>
          <SelectInput label="Billing cycle" value={cycle} isDisabled={busy} onChange={e => setCycle(e.target.value)}>
            {summary.renewals.map(option => <option key={option.cycle} value={option.cycle}>{option.label}</option>)}
          </SelectInput>
          <Text>Current expiry · {summary.expiry}</Text>
          <Text fontWeight="bold">New expiry · {summary.renewals.find(option => option.cycle === cycle)?.expiry}</Text>
          <Text fontSize="sm">This renews the plan for all branches and resets pause limits. No payment is collected or recorded.</Text>
        </>}
      </Stack>
    </AppModal>}
  </>;
}
