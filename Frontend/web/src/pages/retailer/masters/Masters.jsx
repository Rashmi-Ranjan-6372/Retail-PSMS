import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Button, Stack, Text, useToast } from "@chakra-ui/react";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { money } from "../../shared/reports/metrics";
import RecordList from "../../shared/records/RecordList";
import { masterMenu } from "../navigation/superAdminSidebar";
import { catalog } from "./catalog";
import { list, toggle } from "./masterApi";
import MasterForm from "./MasterForm";

const descriptions = {
  products: "Manage products, strengths and prescription requirements.",
  variants: "Manage pack sizes, loose sales, SKUs and barcodes.",
  categories: "Organize products by category and code.",
  manufacturers: "Manage product manufacturers and GST numbers.",
  suppliers: "Manage supplier contacts, licenses and opening balances.",
  customers: "Manage customer contact details and branch associations.",
  "sales-offers": "Manage discounts, eligibility and offer dates.",
};

export default function Masters({ section }) {
  const loadRows = useCallback(
    (signal) => list(section, undefined, signal),
    [section],
  );
  return (
    <RecordList
      section={section}
      item={catalog[section]}
      subtitle={descriptions[section]}
      icon={masterMenu.find((menu) => menu.id === section).icon}
      loadRows={loadRows}
      changeActive={(row) => toggle(section, row)}
      DetailSection={section === "suppliers" ? SupplierInvoices : undefined}
      Editor={MasterForm}
    />
  );
}

// Supplier details show confirmed purchases, including bills entered manually.
function SupplierInvoices({ row }) {
  const [invoices, setInvoices] = useState(null);
  const [failed, setFailed] = useState(false);
  const [downloading, setDownloading] = useState(null);
  const toast = useToast();
  const endpoint = ENDPOINTS.SUPPLIER_INVOICES(row.id);

  useEffect(() => {
    const controller = new AbortController();
    api.get(endpoint, { signal: controller.signal })
      .then(response => setInvoices(response.data))
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [endpoint]);

  async function downloadInvoice(file) {
    setDownloading(file.id);
    try {
      const response = await api.get(endpoint + file.id + "/", { responseType: "blob" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(response.data);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch {
      toast({ status: "error", title: "Could not download this invoice." });
    } finally {
      setDownloading(null);
    }
  }

  return <Stack spacing={3} mt={5}>
    <Text fontWeight="bold">Invoice history</Text>
    {failed ? <Alert status="error">Could not load invoices.</Alert> :
      !invoices && <Text>Loading invoices…</Text>}
    {invoices?.length === 0 && <Text>No purchases recorded.</Text>}
    {invoices?.map(invoice => (
      <Box key={invoice.id} borderWidth="1px" borderRadius="md" p={3}>
        <Text fontWeight="semibold">{invoice.reference} · {money(invoice.total)}</Text>
        <Text fontSize="sm">{invoice.date} · {invoice.branch}</Text>
        {!invoice.files.length && <Text fontSize="sm">No original attached</Text>}
        {invoice.files.map((file, index) => (
          <Button key={file.id} variant="link" colorScheme="teal" size="sm" mt={2} mr={3}
            isLoading={downloading === file.id} isDisabled={downloading !== null}
            onClick={() => downloadInvoice(file)}>
            Download {invoice.files.length === 1 ? "invoice" : "file " + (index + 1)}
          </Button>
        ))}
      </Box>
    ))}
  </Stack>;
}
