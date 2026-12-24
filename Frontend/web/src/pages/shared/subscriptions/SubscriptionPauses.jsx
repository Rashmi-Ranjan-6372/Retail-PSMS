import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Alert,
  Badge,
  Box,
  Button,
  Checkbox,
  Flex,
  IconButton,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Portal,
  SimpleGrid,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import { FaEllipsisV } from "react-icons/fa";
import {
  AppModal,
  DataTable,
  FormCard,
  PageHeader,
  PageNavigation,
  Pagination,
  SelectInput,
  TableLoader,
  TextArea,
  TextInput,
} from "../../../components/common";
import useAuth from "../../../hooks/useAuth";
import { ROLES } from "../../../config/roles";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";

const labels = {
  owner_review: "Owner review",
  pending: "Platform review",
  scheduled: "Scheduled",
  paused: "Paused",
  resumed: "Resumed",
  cancelled: "Cancelled",
  rejected: "Rejected",
};
const actions = {
  request: "Request pause",
  approve: "Approve",
  reject: "Reject",
  cancel: "Cancel request",
  resume: "Resume subscription",
  renew: "Apply paid renewal",
};

function addDays(date, days) {
  if (!date || !Number.isInteger(Number(days)) || days < 1 || days > 365)
    return "—";
  const value = new Date(date + "T00:00:00Z");
  value.setUTCDate(value.getUTCDate() + Number(days));
  return value.toISOString().slice(0, 10);
}

function errorMessage(error) {
  const data = error.response?.data;
  const message =
    data?.detail || data?.message || Object.values(data || {}).flat()[0];
  return typeof message === "string"
    ? message
    : "Could not update the subscription. Refresh and try again.";
}

function PauseDialog({
  action,
  row,
  summary,
  payments,
  platform,
  close,
  reload,
}) {
  const [override, setOverride] = useState(false);
  const [start, setStart] = useState(summary?.earliest || "");
  const [days, setDays] = useState(summary?.rules.minimum || 2);
  const [reason, setReason] = useState("");
  const [payment, setPayment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();
  const requesting = action === "request";

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const payload = { action, subscription: row?.subscription || summary.id };
      if (row) payload.pause = row.id;
      if (requesting)
        Object.assign(payload, { start, days, exception: override });
      if (reason.trim()) payload.reason = reason.trim();
      if (payment) payload.payment = payment;
      await api.post(ENDPOINTS.SUBSCRIPTION_PAUSES, payload);
      toast({ status: "success", title: "Subscription updated" });
      close();
      reload();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <AppModal isOpen title={actions[action]} onClose={() => !busy && close()}>
      <Stack as="form" spacing={4} onSubmit={submit}>
        <Text fontWeight="bold">
          {row?.retailer || summary.retailer} · All branches
        </Text>
        {row && (
          <Text>
            {row.start} to {row.resume_on} · {row.reason}
          </Text>
        )}
        {requesting && (
          <>
            {platform && (
              <Checkbox
                isChecked={override}
                onChange={(event) => {
                  setOverride(event.target.checked);
                  setStart(
                    event.target.checked ? summary.today : summary.earliest,
                  );
                }}
              >
                Grant an exception to this plan’s limits
              </Checkbox>
            )}
            <TextInput
              label="Pause start date"
              type="date"
              min={override ? summary.today : summary.earliest}
              max={summary.expiry}
              value={start}
              onChange={(e) => setStart(e.target.value)}
              isRequired
            />
            <TextInput
              label="Duration in days"
              type="number"
              step={1}
              min={override ? 1 : summary.rules.minimum}
              max={override ? 365 : summary.maximum}
              value={days}
              onChange={(e) => setDays(e.target.value)}
              isRequired
            />
            <Text fontSize="sm">
              Resume on {addDays(start, days)} · Estimated expiry{" "}
              {addDays(summary.expiry, days)}
            </Text>
            <Alert status="warning">
              All branches will be read-only during the pause. Early resumption
              uses one attempt and only the days actually paused.
            </Alert>
          </>
        )}
        {(requesting || action === "reject") && (
          <TextArea
            label={override ? "Exception reason" : "Reason"}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            isRequired
          />
        )}
        {action === "renew" && (
          <>
            <SelectInput
              label="Verified renewal payment"
              value={payment}
              onChange={(e) => setPayment(e.target.value)}
              isRequired
            >
              <option value="">Select a successful payment</option>
              {payments.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.transaction_id || "#" + p.id} · ₹{p.amount} ·{" "}
                  {p.payment_date.slice(0, 10)}
                </option>
              ))}
            </SelectInput>
            <Alert status="warning">
              Confirm this payment is for a new billing cycle. This extends the
              plan and resets pause limits.
            </Alert>
          </>
        )}
        {action === "resume" && (
          <Text>
            Access resumes immediately. Only completed pause days will be added
            to the expiry date.
          </Text>
        )}
        {action === "approve" && (
          <Text>
            Approve this retailer-wide pause? Access stays active until all
            required approvals and the start date.
          </Text>
        )}
        {error && <Alert status="error">{error}</Alert>}
        <Flex gap={2} justify="end">
          <Button isDisabled={busy} onClick={close}>
            Back
          </Button>
          <Button type="submit" colorScheme="teal" isLoading={busy}>
            {actions[action]}
          </Button>
        </Flex>
      </Stack>
    </AppModal>
  );
}

function PauseSummary({ summary, platform, payments, open }) {
  const { rules, current, blocked } = summary;
  const stats = [
    ["Paid days left", summary.days_left],
    ["Attempts completed", summary.attempts + " / " + rules.attempts],
    ["Days used", summary.used + " / " + rules.days],
    ["Days remaining", summary.remaining],
  ];
  return (
    <FormCard>
      <Stack spacing={4}>
        <Flex wrap="wrap" align="center" gap={3}>
          <Text fontWeight="bold">
            {summary.retailer} · {summary.plan} · {summary.billing}
          </Text>
          <Badge
            colorScheme={
              current ? "orange" : summary.status === "active" ? "green" : "red"
            }
          >
            {labels[current] || summary.status}
          </Badge>
          <Text fontSize="sm">
            {current === "paused" ? "Expiry before extension" : "Expiry"} ·{" "}
            {summary.expiry}
          </Text>
        </Flex>
        <SimpleGrid columns={{ base: 2, lg: 4 }} spacing={4}>
          {stats.map(([name, value]) => (
            <Box key={name}>
              <Text fontSize="sm">{name}</Text>
              <Text fontSize="xl" fontWeight="bold">
                {value}
              </Text>
            </Box>
          ))}
        </SimpleGrid>
        {current === "paused" ? (
          <Alert status="warning">
            All branches are paused. Login, reports, exports and support remain
            available. Used days update on resume.
          </Alert>
        ) : current ? (
          <Text>
            One pause is already scheduled or awaiting review. See the history
            below.
          </Text>
        ) : blocked ? (
          <Alert status="info">{blocked}</Alert>
        ) : (
          <Text fontSize="sm">
            Next eligible date {summary.earliest} · {rules.minimum}–
            {summary.maximum} days per pause · {rules.cooldown} days between
            pauses
            {rules.approval && " · Platform approval required"}
          </Text>
        )}
        <Flex gap={3} wrap="wrap">
          <Button
            colorScheme="teal"
            isDisabled={
              !!current ||
              summary.status !== "active" ||
              (!platform && !!blocked)
            }
            onClick={() => open({ action: "request" })}
          >
            {platform ? "Schedule pause" : "Request pause"}
          </Button>
          {platform && (
            <Button
              variant="outline"
              isDisabled={!!current || !payments?.length}
              onClick={() => open({ action: "renew" })}
            >
              Apply paid renewal
            </Button>
          )}
          {!platform && (
            <Button as={Link} to="/support/create" variant="outline">
              Contact support for renewal
            </Button>
          )}
        </Flex>
        {platform && !payments?.length && (
          <Text fontSize="sm">
            Renewal requires an unused successful payment matching the plan
            price.
          </Text>
        )}
      </Stack>
    </FormCard>
  );
}

export default function SubscriptionPauses() {
  const { user, role } = useAuth();
  const platform = role === ROLES.PLATFORM_OWNER;
  const owner = role === ROLES.SUPER_ADMIN;
  const [query, setQuery] = useState({
    page: 1,
    page_size: 10,
    current: platform,
  });
  const [result, setResult] = useState(null);
  const [dialog, setDialog] = useState(null);
  const loading = result?.query !== query;
  const reload = () => setQuery((old) => ({ ...old, page: 1 }));

  useEffect(() => {
    const controller = new AbortController();
    api
      .get(ENDPOINTS.SUBSCRIPTION_PAUSES, {
        params: query,
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (!controller.signal.aborted) setResult({ ...data, query });
      })
      .catch((err) => {
        if (!controller.signal.aborted)
          setResult({ query, error: errorMessage(err) });
      });
    return () => controller.abort();
  }, [query]);

  function rowActions(row) {
    const choices = [];
    if (
      (platform && row.state === "pending") ||
      (owner && row.state === "owner_review")
    )
      choices.push("approve", "reject");
    if (row.state === "paused" && (owner || platform)) choices.push("resume");
    if (
      ["owner_review", "pending", "scheduled"].includes(row.state) &&
      (owner || platform || row.requester === user.username)
    )
      choices.push("cancel");
    if (!choices.length) return "—";
    return (
      <Menu placement="bottom-end">
        <MenuButton
          as={IconButton}
          aria-label={"Actions for pause " + row.id}
          variant="ghost"
          icon={<FaEllipsisV />}
        />
        <Portal>
          <MenuList>
            {choices.map((action) => (
              <MenuItem key={action} onClick={() => setDialog({ row, action })}>
                {actions[action]}
              </MenuItem>
            ))}
          </MenuList>
        </Portal>
      </Menu>
    );
  }

  const columns = [
    {
      Header: "Requested by",
      accessor: "requester",
      Cell: (row) => (
        <Box>
          {platform && <Text fontWeight="bold">{row.retailer}</Text>}
          {row.requester}
        </Box>
      ),
    },
    { Header: "Start", accessor: "start" },
    {
      Header: "Resume",
      accessor: "resume_on",
      Cell: (row) => row.resumed_on || row.resume_on,
    },
    {
      Header: "Days used",
      accessor: "used",
      Cell: (row) => (row.resumed_on ? row.used : "—"),
    },
    {
      Header: "Reason",
      accessor: "reason",
      Cell: (row) => (
        <Box
          minW="140px"
          maxW="300px"
          whiteSpace="normal"
          overflowWrap="anywhere"
        >
          {row.exception && <Badge colorScheme="orange">Exception</Badge>}{" "}
          {row.reason}
          {row.decision && <Text fontSize="xs">{row.decision}</Text>}
        </Box>
      ),
    },
    {
      Header: "Status",
      accessor: "state",
      Cell: (row) => (
        <Badge
          colorScheme={
            row.state === "resumed"
              ? "green"
              : row.state === "rejected"
                ? "red"
                : row.state === "cancelled"
                  ? "gray"
                  : "orange"
          }
        >
          {labels[row.state]}
        </Badge>
      ),
    },
    { Header: "Actions", accessor: "actions", Cell: rowActions },
  ].map((column) => ({ ...column, sortable: false }));

  return (
    <Stack spacing={5}>
      <PageNavigation
        fallback={platform ? "/subscriptions/retailers" : "/dashboard"}
      />
      <PageHeader
        title={platform ? "Subscription Requests" : "My Subscription"}
        subtitle={
          platform
            ? "Review pause requests or select a retailer to manage its plan."
            : owner
              ? "Manage pauses for every branch on this plan."
              : "Your retailer owner must approve a pause before it can take effect."
        }
      >
        <Button variant="outline" onClick={reload} isLoading={loading}>
          Refresh
        </Button>
      </PageHeader>
      {platform && (
        <Box maxW="420px">
          <SelectInput
            label="Retailer"
            value={query.subscription || ""}
            onChange={(e) =>
              setQuery({
                ...query,
                subscription: e.target.value || undefined,
                page: 1,
              })
            }
          >
            <option value="">All retailers</option>
            {result?.options?.map((option) => (
              <option key={option.id} value={option.id}>
                {option.retailer__name}
              </option>
            ))}
          </SelectInput>
        </Box>
      )}
      {loading ? (
        <TableLoader rows={4} />
      ) : result.error ? (
        <Alert status="error">{result.error}</Alert>
      ) : (
        <>
          {result.summary && (
            <PauseSummary
              summary={result.summary}
              platform={platform}
              payments={result.payments}
              open={setDialog}
            />
          )}
          <Flex gap={3} justify="space-between" wrap="wrap">
            <Text fontWeight="bold">Pause history</Text>
            <Checkbox
              isChecked={query.current}
              onChange={(e) =>
                setQuery({ ...query, current: e.target.checked, page: 1 })
              }
            >
              Pending and active only
            </Checkbox>
          </Flex>
          <DataTable
            paged
            data={result.data}
            columns={columns}
            emptyMessage="No pause requests found."
          />
          <Pagination
            page={result.page}
            pageSize={result.page_size}
            count={result.count}
            onChange={(page, page_size) =>
              setQuery({ ...query, page, page_size })
            }
          />
        </>
      )}
      {dialog && (
        <PauseDialog
          {...dialog}
          summary={result.summary}
          payments={result.payments}
          platform={platform}
          close={() => setDialog(null)}
          reload={reload}
        />
      )}
    </Stack>
  );
}
