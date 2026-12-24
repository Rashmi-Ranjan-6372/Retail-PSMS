import SettingsPanel from "../../shared/settings/SettingsPanel";
import { Box, Flex, Grid, Spinner, Switch } from "@chakra-ui/react";
import {
  PageNavigation,
  TextInput,
  SelectInput,
} from "../../../components/common";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { errorText } from "../../shared/records/errorText";
import { settingsMenu } from "./menu";
import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Heading,
  Image,
  Input,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import { Link, useOutletContext } from "react-router-dom";
import FormCard from "../../../components/common/cards/FormCard";
import PageHeader from "../../../components/common/layout/PageHeader";

function LogoSettings() {
  const { branding } = useOutletContext();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();

  async function save(file) {
    setError("");
    if (file?.size > 2 * 1024 * 1024) {
      setError("Choose an image up to 2 MB.");
      return;
    }
    setBusy(true);
    try {
      await branding.updateLogo(file);
      toast({
        status: "success",
        title: file ? "Logo updated" : "Default logo restored",
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not update the logo. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormCard sx={{ p: { base: 3, md: 4 } }}>
      <Stack spacing={3} align="start">
        <Heading size="sm">Retailer logo</Heading>
        <Image
          src={branding.logo}
          alt={branding.name}
          boxSize="88px"
          objectFit="contain"
        />
        <Text fontWeight="bold" overflowWrap="anywhere">
          {branding.name}
        </Text>
        <Text fontSize="sm">
          Everyone at this retailer sees this logo. Choose a PNG, JPEG or WebP
          up to 2 MB and 16 megapixels.
        </Text>
        {error && <Alert status="error">{error}</Alert>}
        <Input
          type="file"
          aria-label="Upload retailer logo"
          accept="image/png,image/jpeg,image/webp"
          isDisabled={busy}
          p={1}
          onChange={(event) => {
            const file = event.target.files[0];
            event.target.value = "";
            if (file) save(file);
          }}
        />
        {branding.custom && (
          <Button
            size="sm"
            variant="outline"
            isDisabled={busy}
            onClick={() => save(null)}
          >
            Restore default logo
          </Button>
        )}
      </Stack>
    </FormCard>
  );
}

const preferences = {
  enable_barcode: "Barcode scanning",
  enable_expiry_alert: "Expiry alerts",
  enable_loose_sale: "Loose sales",
  enable_negative_stock: "Allow negative stock",
};
const zones = [
  ...new Set([
    "Asia/Kolkata",
    "UTC",
    ...(Intl.supportedValuesOf?.("timeZone") || []),
  ]),
];

export default function GeneralSettings({ section }) {
  const { branding } = useOutletContext();
  const toast = useToast();
  const general = section === "general-settings";
  const tax = section === "tax-settings";
  const switches = tax ? { enable_gst: "Enable GST" } : preferences;
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api
      .get(ENDPOINTS.GENERAL_SETTINGS, { signal })
      .then(({ data }) => {
        if (signal.aborted) return;
        setSaved(data);
        setForm(data.data);
      })
      .catch((err) => {
        if (!signal.aborted) setError(errorText(err));
      });
    return () => controller.abort();
  }, []);

  const changes = Object.fromEntries(
    Object.entries(form || {}).filter(
      ([key, value]) => saved.data[key] !== value,
    ),
  );
  async function submit(event) {
    event.preventDefault();
    if (busy || !Object.keys(changes).length) return;
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post(ENDPOINTS.GENERAL_SETTINGS, changes);
      setSaved(data);
      setForm(data.data);
      branding.setTimezone(data.data.timezone);
      toast({ status: "success", title: "Settings saved" });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const values = saved?.data;
  const summary = general
    ? [
        ["Retailer", branding.name],
        ["Currency", values?.currency],
        ["Time zone", values?.timezone],
      ]
    : tax
      ? [
          ["Retailer", branding.name],
          ["GSTIN", saved?.gst_number || "Not provided"],
        ]
      : [
          ["Low stock threshold", values?.low_stock_limit],
          ...Object.entries(preferences).map(([key, label]) => [
            label,
            values?.[key] ? "On" : "Off",
          ]),
        ];
  return (
    <Box>
      <PageNavigation />
      <PageHeader
        title={settingsMenu.find((item) => item.id === section).label}
        subtitle={branding.name + " · All branches"}
      />
      <Grid
        templateColumns={{
          base: "minmax(0, 1fr)",
          lg: "minmax(0, 2fr) minmax(0, 3fr)",
        }}
        alignItems="start"
        gap={3}
      >
        <Stack spacing={3}>
          <SettingsPanel
            title={
              general
                ? "Retailer details"
                : tax
                  ? "GST registration"
                  : "Saved preferences"
            }
            fields={summary}
            result={saved || (error ? { failed: true } : null)}
            status={
              tax &&
              values &&
              (values.enable_gst
                ? { label: "Enabled", color: "green" }
                : { label: "Disabled", color: "orange" })
            }
            action={{
              path: "/settings/backup/create",
              label: "Manage backups",
            }}
          />
          {general && <LogoSettings />}
        </Stack>
        <Stack spacing={3}>
          <FormCard sx={{ p: { base: 3, md: 4 } }}>
            <Stack as="form" onSubmit={submit} spacing={4}>
              <Heading as="h2" size="sm">
                {general
                  ? "Regional settings"
                  : tax
                    ? "GST preferences"
                    : "Inventory and sales"}
              </Heading>
              {error && <Alert status="error">{error}</Alert>}
              {!form && !error && <Spinner />}
              {form && (
                <>
                  {general ? (
                    <>
                      <TextInput
                        label="Currency code"
                        value={form.currency}
                        isRequired
                        maxLength={3}
                        pattern="[A-Za-z]{3}"
                        onChange={(event) =>
                          update("currency", event.target.value.toUpperCase())
                        }
                      />
                      <SelectInput
                        label="Time zone"
                        value={form.timezone}
                        onChange={(event) =>
                          update("timezone", event.target.value)
                        }
                      >
                        {[...new Set([form.timezone, ...zones])].map((zone) => (
                          <option key={zone}>{zone}</option>
                        ))}
                      </SelectInput>
                      <Text fontSize="sm">
                        The navbar clock uses this time zone.
                      </Text>
                    </>
                  ) : (
                    <>
                      {!tax && (
                        <TextInput
                          label="Low stock threshold"
                          type="number"
                          min={0}
                          step={1}
                          isRequired
                          value={form.low_stock_limit}
                          onChange={(event) =>
                            update("low_stock_limit", event.target.value)
                          }
                        />
                      )}
                      {Object.entries(switches).map(([key, label]) => (
                        <Flex
                          key={key}
                          as="label"
                          fontSize="sm"
                          borderTopWidth="1px"
                          pt={3}
                          align="center"
                          justify="space-between"
                          gap={3}
                        >
                          {label}
                          <Switch
                            aria-label={label}
                            colorScheme="teal"
                            isChecked={form[key]}
                            onChange={(event) =>
                              update(key, event.target.checked)
                            }
                          />
                        </Flex>
                      ))}
                    </>
                  )}
                  <Flex justify="end" gap={3} wrap="wrap">
                    <Button
                      variant="ghost"
                      isDisabled={busy}
                      onClick={() => {
                        setForm(saved.data);
                        setError("");
                      }}
                    >
                      Reset
                    </Button>
                    <Button
                      colorScheme="teal"
                      type="submit"
                      isLoading={busy}
                      isDisabled={!Object.keys(changes).length}
                    >
                      Save changes
                    </Button>
                  </Flex>
                </>
              )}
            </Stack>
          </FormCard>
          <FormCard>
            <Heading as="h2" size="sm" mb={3}>
              Related settings
            </Heading>
            <Flex wrap="wrap" gap={3}>
              {settingsMenu
                .filter((item) => item.path && item.id !== section)
                .map((item) => (
                  <Button
                    key={item.id}
                    as={Link}
                    variant="outline"
                    colorScheme="teal"
                    to={item.path}
                  >
                    {item.label}
                  </Button>
                ))}
            </Flex>
          </FormCard>
        </Stack>
      </Grid>
    </Box>
  );
}
