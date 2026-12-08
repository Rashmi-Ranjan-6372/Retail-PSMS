import {
  Box,
  Button,
  Card,
  CardBody,
  FormControl,
  FormLabel,
  Input,
  Select,
  SimpleGrid,
  Textarea,
  VStack,
  HStack,
  Text,
  Alert,
  AlertIcon,
  Spinner,
} from "@chakra-ui/react";

import { useEffect, useState } from "react";
import { getSubscriptionPlans } from "../../../../services/platform-owner/retailerAPI";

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
  start_date: getToday(),
};

const RetailerForm = ({ onSubmit, submitting = false }) => {
  const [form, setForm] = useState(initialForm);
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

    onSubmit({
      ...form,
      plan_id: Number(form.plan_id),
    });
  };

  return (
    <Card borderRadius="xl" shadow="sm">
      <CardBody>
        <Box as="form" onSubmit={handleSubmit}>
          <VStack align="stretch" spacing={6}>
            <Box>
              <Text fontSize="lg" fontWeight="700" color="gray.700">
                Retailer Information
              </Text>
              <Text fontSize="sm" color="gray.500">
                Enter the retailer's business and owner details.
              </Text>
            </Box>

            <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
              <FormControl isRequired>
                <FormLabel>Retailer Name</FormLabel>
                <Input
                  name="retailer_name"
                  value={form.retailer_name}
                  onChange={handleChange}
                  placeholder="Enter retailer name"
                />
              </FormControl>

              <FormControl isRequired>
                <FormLabel>Owner Name</FormLabel>
                <Input
                  name="owner_name"
                  value={form.owner_name}
                  onChange={handleChange}
                  placeholder="Enter owner name"
                />
              </FormControl>

              <FormControl isRequired>
                <FormLabel>Mobile Number</FormLabel>
                <Input
                  name="mobile"
                  value={form.mobile}
                  onChange={handleChange}
                  placeholder="Enter mobile number"
                  maxLength={15}
                />
              </FormControl>

              <FormControl isRequired>
                <FormLabel>Email Address</FormLabel>
                <Input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="Enter email address"
                />
              </FormControl>

              <FormControl>
                <FormLabel>GST Number</FormLabel>
                <Input
                  name="gst_number"
                  value={form.gst_number}
                  onChange={handleChange}
                  placeholder="Enter GST number"
                />
              </FormControl>

              <FormControl>
                <FormLabel>License Number</FormLabel>
                <Input
                  name="license_number"
                  value={form.license_number}
                  onChange={handleChange}
                  placeholder="Enter license number"
                />
              </FormControl>

              <FormControl gridColumn={{ md: "span 2" }}>
                <FormLabel>Business Address</FormLabel>
                <Textarea
                  name="address"
                  value={form.address}
                  onChange={handleChange}
                  placeholder="Enter business address"
                  rows={3}
                />
              </FormControl>
            </SimpleGrid>

            <Box>
              <Text fontSize="lg" fontWeight="700" color="gray.700">
                Initial Branch
              </Text>
              <Text fontSize="sm" color="gray.500">
                The first branch will be created automatically.
              </Text>
            </Box>

            <FormControl isRequired>
              <FormLabel>Branch Name</FormLabel>
              <Input
                name="branch_name"
                value={form.branch_name}
                onChange={handleChange}
                placeholder="Enter main branch name"
              />
            </FormControl>

            <Box>
              <Text fontSize="lg" fontWeight="700" color="gray.700">
                Subscription Details
              </Text>
              <Text fontSize="sm" color="gray.500">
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
              <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
                <FormControl isRequired>
                  <FormLabel>Subscription Plan</FormLabel>
                  <Select
                    name="plan_id"
                    value={form.plan_id}
                    onChange={handleChange}
                    placeholder="Select subscription plan"
                  >
                    {plans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name} — Monthly: ₹{plan.monthly_price} / Yearly: ₹
                        {plan.yearly_price}
                      </option>
                    ))}
                  </Select>
                </FormControl>

                <FormControl isRequired>
                  <FormLabel>Billing Cycle</FormLabel>
                  <Select
                    name="billing_cycle"
                    value={form.billing_cycle}
                    onChange={handleChange}
                  >
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </Select>
                </FormControl>

                <FormControl isRequired>
                  <FormLabel>Subscription Start Date</FormLabel>
                  <Input
                    type="date"
                    name="start_date"
                    value={form.start_date}
                    onChange={handleChange}
                  />
                </FormControl>
              </SimpleGrid>
            )}

            <HStack justify="flex-end">
              <Button
                type="submit"
                colorScheme="teal"
                isLoading={submitting}
                loadingText="Creating retailer..."
                isDisabled={loadingPlans || !!planError || !form.plan_id}
              >
                Create Retailer
              </Button>
            </HStack>
          </VStack>
        </Box>
      </CardBody>
    </Card>
  );
};

export default RetailerForm;
