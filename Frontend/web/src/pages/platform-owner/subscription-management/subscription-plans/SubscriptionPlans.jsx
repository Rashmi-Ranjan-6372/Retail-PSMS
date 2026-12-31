import ResponsiveModalContent from "../../../../components/common/modal/ResponsiveModalContent";
import PausePolicy from "../../../shared/subscriptions/PausePolicy";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Button,
  FormControl,
  FormLabel,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  SimpleGrid,
  Spinner,
  Switch,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  useDisclosure,
  useToast,
  VStack,
} from "@chakra-ui/react";
import PageHeader from "../../../../components/common/layout/PageHeader";
import PageNavigation from "../../../../components/common/layout/PageNavigation";
import { ConfirmModal } from "../../../../components/common";
import { SelectInput, TextInput } from "../../../../components/common/inputs";
import {
  modalBody,
  modalCloseButton,
  modalFooter,
  modalHeader,
  modalOverlay,
} from "../../../../styles/components/modal";
import SubscriptionActions from "../shared/components/SubscriptionActions";
import SubscriptionPlanFilters from "./components/SubscriptionPlanFilters";
import SubscriptionPlanStats from "./components/SubscriptionPlanStats";
import SubscriptionTable from "../shared/components/SubscriptionTable";
import SortableHeader from "../shared/components/SortableHeader";
import useSortableRows from "../shared/hooks/useSortableRows";
import {
  createSubscriptionPlan,
  deleteSubscriptionPlan,
  getSubscriptionPlans,
  updateSubscriptionPlan,
} from "../shared/subscriptionApi";

const defaultPolicy = {
  monthly: { enabled: true, approval: true, attempts: 1, days: 7, minimum: 2, maximum: 7, cooldown: 7 },
  yearly: { enabled: true, approval: true, attempts: 3, days: 30, minimum: 2, maximum: 15, cooldown: 15 },
};

const initialForm = {
  pause_policy: defaultPolicy,
  name: "",
  plan_type: "starter",
  monthly_price: "0",
  quarterly_price: "0",
  yearly_price: "0",
  max_users: "0",
  max_branches: "0",
  max_products: "1000",
  is_active: true,
};

const formatCurrency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const SubscriptionPlans = ({ initialSearch = "" }) => {
  const toast = useToast();
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [plans, setPlans] = useState([]);
  const [filters, setFilters] = useState({ search: initialSearch, planType: "", status: "" });
  const [form, setForm] = useState(initialForm);
  const [editingPlan, setEditingPlan] = useState(null);
  const [pendingStatusChange, setPendingStatusChange] = useState(null);
  const [statusChangeLoading, setStatusChangeLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setPlans(await getSubscriptionPlans());
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load subscription plans.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isCurrent = true;
    getSubscriptionPlans()
      .then((loadedPlans) => {
        if (isCurrent) setPlans(loadedPlans);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(requestError.response?.data?.message || "Unable to load subscription plans.");
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => { isCurrent = false; };
  }, []);

  const filteredPlans = useMemo(() => {
    const search = filters.search.trim().toLowerCase();
    return plans.filter((plan) => {
      const matchesSearch = !search || plan.name.toLowerCase().includes(search);
      const matchesType = !filters.planType || plan.plan_type === filters.planType;
      const matchesStatus = !filters.status ||
        (filters.status === "active" ? plan.is_active : !plan.is_active);
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [plans, filters]);
  const { sortedRows: sortedPlans, sort, onSort } = useSortableRows(filteredPlans, "name");

  const openForm = (plan = null) => {
    setError("");
    setEditingPlan(plan);
    setForm(plan ? {
      pause_policy: plan.pause_policy || defaultPolicy,
      name: plan.name,
      plan_type: plan.plan_type,
      monthly_price: String(plan.monthly_price),
      quarterly_price: String(plan.quarterly_price),
      yearly_price: String(plan.yearly_price),
      max_users: String(plan.max_users),
      max_branches: String(plan.max_branches),
      max_products: String(plan.max_products),
      is_active: plan.is_active,
    } : initialForm);
    onOpen();
  };

  const savePlan = async (event) => {
    event.preventDefault();
    setSaving(true);
    for (const [cycle, rule] of Object.entries(form.pause_policy)) {
      if (!(Number(rule.minimum) <= Number(rule.maximum) && Number(rule.maximum) <= Number(rule.days))) {
        setError("Check " + cycle + " minimum, maximum and total pause days.");
        setSaving(false);
        return;
      }
    }
    const payload = {
      ...form,
      monthly_price: Number(form.monthly_price),
      quarterly_price: Number(form.quarterly_price),
      yearly_price: Number(form.yearly_price),
      max_users: Number(form.max_users),
      max_branches: Number(form.max_branches),
      max_products: Number(form.max_products),
    };
    try {
      if (editingPlan) await updateSubscriptionPlan(editingPlan.id, payload);
      else await createSubscriptionPlan(payload);
      toast({ title: editingPlan ? "Plan updated" : "Plan created", status: "success", duration: 2500 });
      onClose();
      await loadPlans();
    } catch (requestError) {
      const details = requestError.response?.data;
      setError(details?.message || Object.values(details || {}).flat().join(" ") || "Unable to save this plan.");
    } finally {
      setSaving(false);
    }
  };

  const confirmPlanStatusChange = async () => {
    if (!pendingStatusChange) return;
    const { plan, action } = pendingStatusChange;
    setStatusChangeLoading(true);
    try {
      if (action === "reactivate") {
        await updateSubscriptionPlan(plan.id, { is_active: true });
      } else {
        await deleteSubscriptionPlan(plan.id);
      }
      toast({
        title: action === "reactivate" ? "Plan reactivated" : "Plan deactivated",
        status: "success",
        duration: 2500,
      });
      setPendingStatusChange(null);
      await loadPlans();
    } catch (requestError) {
      setError(requestError.response?.data?.message || `Unable to ${action} this plan.`);
    } finally {
      setStatusChangeLoading(false);
    }
  };

  const setField = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <Box>
      <PageNavigation fallback="/subscriptions/retailers" />
      <PageHeader title="Subscription Plans" subtitle="Create and manage plans available to retailer accounts." mb={5} />
      <SubscriptionPlanStats plans={plans} />
      {error && <Alert status="error" mb={4}><AlertIcon />{error}</Alert>}
      <SubscriptionPlanFilters
        filters={filters}
        onFilterChange={(updates) => setFilters((current) => ({ ...current, ...updates }))}
        onReset={() => setFilters({ search: "", planType: "", status: "" })}
        onCreate={() => openForm()}
      />
      <Text mb={3} color="gray.600" fontSize="sm">
        Showing {filteredPlans.length} of {plans.length} plans
      </Text>
      {loading ? <Box py={12} textAlign="center"><Spinner color="teal.500" /></Box> : (
        <SubscriptionTable rows={sortedPlans} header={
            <Thead><Tr>
              <SortableHeader label="Plan" sortKey="name" sort={sort} onSort={onSort} />
              <SortableHeader label="Type" sortKey="plan_type" sort={sort} onSort={onSort} />
              <SortableHeader isNumeric label="Monthly" sortKey="monthly_price" sort={sort} onSort={onSort} />
              <SortableHeader isNumeric label="Quarterly" sortKey="quarterly_price" sort={sort} onSort={onSort} />
              <SortableHeader isNumeric label="Yearly" sortKey="yearly_price" sort={sort} onSort={onSort} />
              <SortableHeader isNumeric label="Max users" sortKey="max_users" sort={sort} onSort={onSort} />
              <SortableHeader isNumeric label="Max branches" sortKey="max_branches" sort={sort} onSort={onSort} />
              <SortableHeader isNumeric label="Max products" sortKey="max_products" sort={sort} onSort={onSort} />
              <SortableHeader label="Status" sortKey="is_active" sort={sort} onSort={onSort} />
              <Th textAlign="right">Actions</Th>
            </Tr></Thead>
        }>
            {visible => <>{visible.map((plan) => (
              <Tr key={plan.id}>
                <Td fontWeight="600">{plan.name}</Td><Td textTransform="capitalize">{plan.plan_type}</Td>
                <Td isNumeric>{formatCurrency(plan.monthly_price)}</Td>
                <Td isNumeric>{formatCurrency(plan.quarterly_price)}</Td>
                <Td isNumeric>{formatCurrency(plan.yearly_price)}</Td>
                <Td isNumeric>{plan.max_users || "Unlimited"}</Td><Td isNumeric>{plan.max_branches || "Unlimited"}</Td><Td isNumeric>{plan.max_products || "Unlimited"}</Td>
                <Td><Badge colorScheme={plan.is_active ? "green" : "gray"}>{plan.is_active ? "Active" : "Inactive"}</Badge></Td>
                <Td textAlign="right">
                  <SubscriptionActions
                    label={plan.name}
                    isActive={plan.is_active}
                    onEdit={() => openForm(plan)}
                    onDeactivate={() => setPendingStatusChange({ plan, action: "deactivate" })}
                    onReactivate={() => setPendingStatusChange({ plan, action: "reactivate" })}
                  />
                </Td>
              </Tr>
            ))}
            {!sortedPlans.length && (
              <Tr><Td colSpan={10} textAlign="center">{plans.length ? "No plans match your search and filters." : "No subscription plans yet. Add a plan to get started."}</Td></Tr>
            )}</>}
        </SubscriptionTable>
      )}
      <Modal isOpen={isOpen} onClose={onClose} size="xl" isCentered scrollBehavior="inside">
        <ModalOverlay sx={modalOverlay} />
        <ResponsiveModalContent as="form" onSubmit={savePlan}>
          <ModalHeader sx={modalHeader}>{editingPlan ? "Edit subscription plan" : "Create subscription plan"}</ModalHeader>
          <ModalCloseButton sx={modalCloseButton} />
          <ModalBody sx={modalBody}><VStack spacing={4} align="stretch">
            <TextInput label="Plan name" value={form.name} onChange={(event) => setField("name", event.target.value)} isRequired />
            <SelectInput label="Plan type" value={form.plan_type} onChange={(event) => setField("plan_type", event.target.value)} isRequired>
              {["trial", "starter", "professional", "enterprise"].map((type) => <option key={type} value={type}>{type}</option>)}
            </SelectInput>
            <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={4}>
              {[
                ["monthly_price", "Monthly price"],
                ["quarterly_price", "Quarterly price"],
                ["yearly_price", "Yearly price"],
                ["max_users", "Max users (0 = unlimited)"],
                ["max_branches", "Max branches (0 = unlimited)"],
                ["max_products", "Max products (0 = unlimited)"],
              ].map(([key, label]) => (
                <TextInput
                  key={key}
                  label={label}
                  type="number"
                  min="0"
                  step={key.includes("price") ? "0.01" : "1"}
                  value={form[key]}
                  onChange={(event) => setField(key, event.target.value)}
                  isRequired
                />
              ))}
            </SimpleGrid>
            <PausePolicy value={form.pause_policy} onChange={value => setField("pause_policy", value)} />
            {error && <Alert status="error">{error}</Alert>}
            <FormControl display="flex" alignItems="center"><FormLabel mb="0">Active plan</FormLabel><Switch isChecked={form.is_active} onChange={(event) => setField("is_active", event.target.checked)} /></FormControl>
          </VStack></ModalBody>
          <ModalFooter sx={modalFooter}><Button mr={3} variant="ghost" onClick={onClose}>Cancel</Button><Button colorScheme="teal" type="submit" isLoading={saving}>Save plan</Button></ModalFooter>
        </ResponsiveModalContent>
      </Modal>
      <ConfirmModal
        isOpen={Boolean(pendingStatusChange)}
        onClose={() => {
          if (!statusChangeLoading) setPendingStatusChange(null);
        }}
        onConfirm={confirmPlanStatusChange}
        isLoading={statusChangeLoading}
        isDestructive={pendingStatusChange?.action === "deactivate"}
        title={pendingStatusChange?.action === "reactivate" ? "Reactivate Plan?" : "Deactivate Plan?"}
        message={pendingStatusChange ? `Are you sure you want to ${pendingStatusChange.action} the ${pendingStatusChange.plan.name} plan?` : ""}
        confirmText={pendingStatusChange?.action === "reactivate" ? "Reactivate" : "Deactivate"}
      />
    </Box>
  );
};

export default SubscriptionPlans;
