import {
  Box,
  Button,
  SimpleGrid,
  VStack,
  HStack,
  Text,
  Alert,
  AlertIcon,
  Spinner,
} from "@chakra-ui/react";
import {
  TextInput,
  TextArea,
  SelectInput,
} from "../../../../../components/common/inputs";
import { AppModal } from "../../../../../components/common/modal";

import { useEffect, useState } from "react";
import { getSubscriptionPlans } from "../../shared/retailerAPI";
import { colors } from "../../../../../styles/common/colors";

const getToday = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().split("T")[0];
};

const initialForm = {
  retailer_name: "",
  owner_name: "",
  mobile: "",
  email: "",
  address: "",
  gst_number: "",
  license_number: "",
  branch_name: "",
  plan_id: "",
  billing_cycle: "monthly",
};

const RetailerForm = ({ onSubmit, onClose, submitting = false }) => {
  const [form, setForm] = useState(() => ({ ...initialForm, start_date: getToday() }));
  const [plans, setPlans] = useState([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [planError, setPlanError] = useState("");

  useEffect(() => {
    const fetchPlans = async () => {
      try {
        const response = await getSubscriptionPlans();
        const data = response.data?.data || [];

        setPlans(data.filter((plan) => plan.is_active));

        if (data.filter((plan) => plan.is_active).length === 0) {
          setPlanError("No active subscription plans are available.");
        }
      } catch (error) {
        setPlanError(
          error?.response?.data?.message ||
            "Unable to load subscription plans.",
        );
      } finally {
        setLoadingPlans(false);
      }
    };

    fetchPlans();
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (submitting || loadingPlans || planError || !form.plan_id) return;

    onSubmit({
      ...form,
      plan_id: Number(form.plan_id),
    });
  };

  return (
    <AppModal
      isOpen
      title="Create Retailer"
      size={{ base: "xs", sm: "sm", md: "xl", lg: "2xl" }}
      gutter="clamp(12px, 5vmin, 48px)"
      onClose={submitting ? () => {} : onClose}
      footer={
        <>
          <Button size={{ base: "sm", md: "md" }} variant="ghost" onClick={onClose} isDisabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            size={{ base: "sm", md: "md" }}
            form="create-retailer"
            colorScheme="teal"
            isLoading={submitting}
            loadingText="Creating..."
            isDisabled={loadingPlans || !!planError || !form.plan_id}
          >
            Create Retailer
          </Button>
        </>
      }
    >
      <VStack as="form" id="create-retailer" onSubmit={handleSubmit} align="stretch" spacing={2}>
        <Box>
          <Text fontSize="md" fontWeight="700" color={colors.textPrimary}>
            Retailer Information
          </Text>
          <Text fontSize="sm" color={colors.textSecondary}>
            Enter the retailer's business and owner details.
          </Text>
        </Box>

        <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} spacing={2}>
          <TextInput
            label="Retailer Name"
            name="retailer_name"
            value={form.retailer_name}
            onChange={handleChange}
            isRequired
          />

          <TextInput
            label="Owner Name"
            name="owner_name"
            value={form.owner_name}
            onChange={handleChange}
            isRequired
          />

          <TextInput
            label="Mobile Number"
            name="mobile"
            value={form.mobile}
            onChange={handleChange}
            maxLength={15}
            isRequired
          />

          <TextInput
            label="Email Address"
            type="email"
            name="email"
            value={form.email}
            onChange={handleChange}
            isRequired
          />

          <TextInput
            label="GST Number"
            name="gst_number"
            value={form.gst_number}
            onChange={handleChange}
          />

          <TextInput
            label="License Number"
            name="license_number"
            value={form.license_number}
            onChange={handleChange}
          />

          <Box gridColumn="1 / -1">
            <TextArea
              label="Business Address"
              name="address"
              value={form.address}
              onChange={handleChange}
              rows={2}
            />
          </Box>
        </SimpleGrid>

        <Box>
          <Text fontSize="md" fontWeight="700" color={colors.textPrimary}>
            Initial Branch
          </Text>
          <Text fontSize="sm" color={colors.textSecondary}>
            The first branch will be created automatically.
          </Text>
        </Box>

        <TextInput
          label="Branch Name"
          name="branch_name"
          value={form.branch_name}
          onChange={handleChange}
          isRequired
        />

        <Box>
          <Text fontSize="md" fontWeight="700" color={colors.textPrimary}>
            Subscription Details
          </Text>
          <Text fontSize="sm" color={colors.textSecondary}>
            Select the initial subscription plan.
          </Text>
        </Box>

        {loadingPlans ? (
          <HStack>
            <Spinner size="sm" color="teal.500" />
            <Text fontSize="sm">Loading subscription plans...</Text>
          </HStack>
        ) : planError ? (
          <Alert status="error" borderRadius="md">
            <AlertIcon />
            {planError}
          </Alert>
        ) : (
          <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} spacing={2}>
            <SelectInput
              label="Subscription Plan"
              name="plan_id"
              value={form.plan_id}
              onChange={handleChange}
              isRequired
            >
              <option value="" />
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} — Monthly: ₹{plan.monthly_price} / Yearly: ₹
                  {plan.yearly_price}
                </option>
              ))}
            </SelectInput>

            <SelectInput
              label="Billing Cycle"
              name="billing_cycle"
              value={form.billing_cycle}
              onChange={handleChange}
              isRequired
            >
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </SelectInput>

            <Box gridColumn={{ base: "auto", md: "span 2", lg: "auto" }}>
              <TextInput
                label="Subscription Start Date"
                type="date"
                name="start_date"
                value={form.start_date}
                onChange={handleChange}
                isRequired
              />
            </Box>
          </SimpleGrid>
        )}
      </VStack>
    </AppModal>
  );
};

export default RetailerForm;
