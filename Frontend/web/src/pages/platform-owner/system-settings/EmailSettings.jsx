import { useEffect, useState } from "react";
import {
  Alert, AlertIcon, Box, Button, Flex,
  Heading, HStack, SimpleGrid, Spinner, Stack, Text, useToast,
} from "@chakra-ui/react";

import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import FormCard from "../../../components/common/cards/FormCard";
import { SelectInput, TextInput } from "../../../components/common/inputs";
import PageNavigation from "../../../components/common/layout/PageNavigation";
import PageHeader from "../../../components/common/layout/PageHeader";
import useAuth from "../../../hooks/useAuth";

const emptyForm = {
  smtp_host: "",
  smtp_port: 587,
  email_host_user: "",
  from_email: "",
  smtp_password: "",
  security: "tls",
};

const formFields = [
  { name: "smtp_host", label: "SMTP host", type: "text" },
  { name: "smtp_port", label: "Port", type: "number", min: 1, max: 65535 },
  { name: "email_host_user", label: "SMTP account", type: "email" },
  { name: "from_email", label: "From address", type: "email" },
];

function toForm(configuration) {
  if (!configuration) return emptyForm;
  return {
    smtp_host: configuration.smtp_host,
    smtp_port: configuration.smtp_port,
    email_host_user: configuration.email_host_user,
    from_email: configuration.from_email,
    smtp_password: "",
    security: configuration.use_tls ? "tls" : configuration.use_ssl ? "ssl" : "none",
  };
}

function errorMessage(error, fallback) {
  const data = error.response?.data;
  const fieldErrors = Object.values(data?.errors ?? {}).flat().filter(
    (value) => typeof value === "string",
  );
  return fieldErrors.join(" ") || data?.message || fallback;
}

export default function EmailSettings({ retailer = false, embedded = false, onActivity }) {
  const { user } = useAuth();
  const toast = useToast();
  const endpoint = retailer ? ENDPOINTS.RETAILER_EMAIL_CONFIGURATION : ENDPOINTS.PLATFORM_EMAIL_CONFIGURATION;
  const testEndpoint = retailer ? ENDPOINTS.RETAILER_SMTP_TEST : ENDPOINTS.PLATFORM_SMTP_TEST;
  const [configuration, setConfiguration] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [recipient, setRecipient] = useState(user?.email ?? "");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [action, setAction] = useState("");
  const [errorMessageText, setErrorMessageText] = useState("");
  const dirty = Object.entries(toForm(configuration)).some(
    ([field, value]) => String(form[field]) !== String(value),
  );

  useEffect(() => {
    const controller = new AbortController();
    api.get(endpoint, { signal: controller.signal }).then(({ data }) => {
      if (controller.signal.aborted) return;
      setConfiguration(data.data);
      setForm(toForm(data.data));
    }).catch((error) => {
      if (controller.signal.aborted) return;
      setLoadFailed(true);
      setErrorMessageText(errorMessage(error, "Could not load email settings."));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [endpoint]);

  async function run(name, request, failure) {
    setAction(name);
    setErrorMessageText("");
    try {
      await request();
      onActivity?.();
    } catch (error) {
      setErrorMessageText(errorMessage(error, failure));
    } finally {
      setAction("");
    }
  }

  function updateField({ target: { name, value } }) {
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  function save(event) {
    event.preventDefault();
    const { security, smtp_password, ...fields } = form;
    const payload = {
      ...fields,
      smtp_port: Number(fields.smtp_port),
      use_tls: security === "tls",
      use_ssl: security === "ssl",
      ...(smtp_password && { smtp_password }),
    };
    run("save", async () => {
      const { data } = configuration
        ? await api.put(endpoint, payload)
        : await api.post(endpoint, payload);
      setConfiguration(data.data);
      setForm(toForm(data.data));
      toast({ status: "success", title: "Email settings saved" });
    }, "Could not save email settings.");
  }

  function sendTest(event) {
    event.preventDefault();
    run("test", async () => {
      const { data } = await api.post(testEndpoint, {
        recipient_email: recipient.trim() || user?.email,
      });
      setConfiguration((previous) => ({
        ...previous,
        is_verified: true,
        last_tested_at: data.data?.last_tested_at ?? previous.last_tested_at,
      }));
      toast({ status: "success", title: "Test email sent", description: "SMTP is verified." });
    }, "Could not send the test email.");
  }

  function toggleActivation() {
    run("activate", async () => {
      const { data } = await api.put(endpoint, { is_active: !configuration.is_active });
      setConfiguration(data.data);
      toast({ status: "success", title: data.data.is_active ? "Email activated" : "Email deactivated" });
    }, "Could not update email activation.");
  }

  return (
    <Box maxW={embedded ? undefined : "56rem"} minW={0}>
      {!embedded && !retailer && <PageNavigation fallback="/settings/platform" />}
      {!embedded && <PageHeader title={retailer ? "Retailer Email" : "Platform Email"} mb={3} />}
      <FormCard sx={{ p: { base: 3, md: 4 } }}>
        <Stack spacing={3}>
          {embedded && <Heading as="h2" size="sm">Platform Email</Heading>}
          {errorMessageText && <Alert status="error"><AlertIcon />{errorMessageText}</Alert>}
          {loading && <Spinner aria-label="Loading email settings" />}
          {!loading && !loadFailed && (
            <>
              <Stack as="form" onSubmit={save} spacing={3}>
                <SimpleGrid
                  columns={{ base: 1, sm: 2, xl: embedded ? 2 : 3 }}
                  columnGap={3}
                  rowGap={4}
                >
                  {formFields.map(({ name, label, ...props }) => (
                    <TextInput key={name} {...props} label={label} name={name} size="sm" isRequired
                      value={form[name]} onChange={updateField} isDisabled={!!action} />
                  ))}
                  <SelectInput label="Connection security" size="sm" name="security" value={form.security}
                    onChange={updateField} isDisabled={!!action}>
                    <option value="tls">STARTTLS</option>
                    <option value="ssl">SSL/TLS</option>
                    <option value="none">None</option>
                  </SelectInput>
                  <TextInput label="SMTP password" size="sm" name="smtp_password" type="password"
                    autoComplete="new-password" isRequired={!configuration?.password_configured}
                    helperText={configuration?.password_configured ? "Leave blank to keep the saved password." : undefined}
                    value={form.smtp_password} onChange={updateField} isDisabled={!!action} />
                </SimpleGrid>
                <Flex align="center" wrap="wrap" gap={2}>
                  <Button size="sm" type="submit" isLoading={action === "save"} isDisabled={!!action || !dirty}>
                    Save email settings
                  </Button>
                  {configuration && (
                    <Text fontSize="sm">
                      {configuration.is_active ? "Active" : "Inactive"} · {configuration.is_verified ? "Verified" : "Verification required"}
                    </Text>
                  )}
                </Flex>
              </Stack>
              {configuration && (
                <Stack spacing={2} pt={3} borderTopWidth="1px">
                  <Flex as="form" onSubmit={sendTest}
                    align="end" wrap="wrap" gap={2}>
                    <Box flex="1 1 13rem" maxW={{ md: "23rem" }}>
                      <TextInput label="Test recipient" size="sm" type="email" value={recipient}
                        placeholder={user?.email} isRequired={!user?.email}
                        onChange={(event) => setRecipient(event.target.value)} isDisabled={!!action} />
                    </Box>
                    <HStack flexWrap="wrap">
                      <Button size="sm" type="submit" variant="outline" isDisabled={!!action || dirty} isLoading={action === "test"}>
                        Send test email
                      </Button>
                      <Button size="sm" type="button" variant="outline" onClick={toggleActivation}
                        isDisabled={!!action || dirty || (!configuration.is_verified && !configuration.is_active)}
                        isLoading={action === "activate"}>
                        {configuration.is_active ? "Deactivate" : "Activate"}
                      </Button>
                    </HStack>
                  </Flex>
                  {configuration.last_tested_at && (
                    <Text fontSize="xs" color="var(--app-text-secondary)">
                      Last successful test {new Date(configuration.last_tested_at).toLocaleString()}
                    </Text>
                  )}
                </Stack>
              )}
            </>
          )}
        </Stack>
      </FormCard>
    </Box>
  );
}
