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

import { useEffect, useRef, useState } from "react";
import { getSubscriptionPlans } from "../../shared/retailerAPI";
import { colors } from "../../../../../styles/common/colors";

const headingSize = "clamp(0.875rem, 2vmin, 1rem)";
const smallSize = "clamp(0.75rem, 1.75vmin, 0.875rem)";
const fieldGap = "clamp(10px, 1.5vmin, 12px)";
const buttonStyle = {
  h: "clamp(2.25rem, 5vmin, 2.5rem)",
  px: "clamp(0.625rem, 2vmin, 1rem)",
  fontSize: headingSize,
};
const formStyle = {
  "& input, & select, & textarea": {
    fontSize: "clamp(0.875rem, 1.875vmin, 0.9375rem)",
    "@media (pointer: coarse)": { fontSize: "1rem" },
  },
  "& input, & select": { h: "clamp(2.625rem, 6vmin, 3.4375rem)" },
  "& textarea": { minH: "clamp(4.5rem, 10vmin, 6rem)" },
  "& label": { fontSize: smallSize },
};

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
  const [errors, setErrors] = useState({});
  const errorSummary = useRef(null);
  const planRequest = useRef(null);

  useEffect(() => {
    let active = true;
    const fetchPlans = async () => {
      try {
        planRequest.current ??= getSubscriptionPlans();
        const response = await planRequest.current;
        if (!active) return;
        const data = response.data?.data || [];
        const available = data.filter((plan) => plan.is_active);
        setPlans(available);
        if (!available.length) {
          setPlanError("No active subscription plans are available.");
        }
      } catch (error) {
        if (!active) return;
        setPlanError(
          error?.response?.data?.message ||
            "Unable to load subscription plans.",
        );
      } finally {
        if (active) setLoadingPlans(false);
      }
    };

    fetchPlans();
    return () => { active = false; };
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;
    if (errors[name]) {
      const remaining = { ...errors };
      delete remaining[name];
      setErrors(remaining);
    }

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || loadingPlans || planError || !form.plan_id) return;

    const rejected = await onSubmit({
      ...form,
      plan_id: Number(form.plan_id),
    });
    if (rejected) {
      setErrors(rejected);
      requestAnimationFrame(() => errorSummary.current?.focus());
    }
  };

  return (
    <AppModal
      isOpen
      title={<Box as="span" fontSize="clamp(1rem, 2.25vmin, 1.125rem)">Create Retailer</Box>}
      size="5xl"
      blurOverlay={false}
      onClose={submitting ? () => {} : onClose}
      footer={
        <>
          <Button sx={buttonStyle} variant="ghost" onClick={onClose} isDisabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            sx={buttonStyle}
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
      <VStack as="form" id="create-retailer" onSubmit={handleSubmit} align="stretch" spacing={2} sx={formStyle}>
        {Object.keys(errors).length > 0 && (
          <Alert status="error" ref={errorSummary} tabIndex={-1} borderRadius="md">
            <AlertIcon />
            <Box>
              <Text fontWeight="bold">Check the following fields</Text>
              {Object.entries(errors).map(([field, messages]) => (
                <Text key={field} fontSize="sm">
                  {field === "plan_id" ? "Subscription plan" : field.replaceAll("_", " ")} — {Array.isArray(messages) ? messages.join(" ") : String(messages)}
                </Text>
              ))}
            </Box>
          </Alert>
        )}
        <Box>
          <Text fontSize={headingSize} fontWeight="700" color={colors.textPrimary}>
            Retailer Information
          </Text>
          <Text fontSize={smallSize} color={colors.textSecondary}>
            Enter the retailer's business and owner details.
          </Text>
        </Box>

        <SimpleGrid minChildWidth="min(100%, 16rem)" spacing={fieldGap}>
          <TextInput
            label="Retailer Name"
            name="retailer_name"
            maxLength={255}
            pattern=".*\S.*"
            value={form.retailer_name}
            onChange={handleChange}
            isRequired
          />

          <TextInput
            label="Owner Name"
            name="owner_name"
            maxLength={255}
            pattern=".*\S.*"
            value={form.owner_name}
            onChange={handleChange}
            isRequired
          />

          <TextInput
            label="Mobile Number"
            name="mobile"
            pattern=".*\S.*"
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
          <Text fontSize={headingSize} fontWeight="700" color={colors.textPrimary}>
            Initial Branch
          </Text>
          <Text fontSize={smallSize} color={colors.textSecondary}>
            The first branch will be created automatically.
          </Text>
        </Box>

        <TextInput
          label="Branch Name"
          name="branch_name"
          maxLength={255}
          pattern=".*\S.*"
          value={form.branch_name}
          onChange={handleChange}
          isRequired
        />

        <Box>
          <Text fontSize={headingSize} fontWeight="700" color={colors.textPrimary}>
            Subscription Details
          </Text>
          <Text fontSize={smallSize} color={colors.textSecondary}>
            Select the initial subscription plan.
          </Text>
        </Box>

        {loadingPlans ? (
          <HStack>
            <Spinner size="sm" color="teal.500" />
            <Text fontSize={smallSize}>Loading subscription plans...</Text>
          </HStack>
        ) : planError ? (
          <Alert status="error" borderRadius="md">
            <AlertIcon />
            {planError}
          </Alert>
        ) : (
          <SimpleGrid
            templateColumns={{
              base: "minmax(0, 1fr)",
              md: "repeat(2, minmax(0, 1fr))",
              lg: "minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1.25fr)",
            }}
            spacing={fieldGap}
            sx={{ "& > :first-of-type": { gridColumn: { md: "1 / -1", lg: "auto" } } }}
          >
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
                  {plan.name} — Monthly: ₹{plan.monthly_price} / Quarterly: ₹{plan.quarterly_price} / Yearly: ₹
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
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
            </SelectInput>

            <Box minW={0}>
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
