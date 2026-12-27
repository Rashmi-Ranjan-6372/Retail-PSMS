import Pagination from "../../../components/common/table/Pagination";
import DownloadButton from "../../../components/common/buttons/DownloadButton";
import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Flex, Stack, Text } from "@chakra-ui/react";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { money } from "../../shared/reports/metrics";
import RecordList from "../../shared/records/RecordList";
import { masterMenu } from "../navigation/superAdminSidebar";
import { catalog } from "./catalog";
import { list, toggle } from "./masterApi";
import { PackagingDetails } from "./Packaging";
import MasterForm from "./MasterForm";

const descriptions = {
  products: "Manage products, packaging and prescription requirements.",
  categories: "Organize products by category and code.",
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
      DetailSection={{ suppliers: SupplierInvoices, products: PackagingDetails }[section]}
      Editor={MasterForm}
      copyRecord={row => {
        const copy = { copied: true };
        const skip = ["code", "phone", "alternate_phone", "mobile", "email", "gst_no", "drug_license_no", "credit_limit", "opening_balance"];
        for (const { key } of catalog[section].fields) {
          if (!skip.includes(key)) copy[key] = row[key];
        }
        return copy;
      }}
    />
  );
}

// Supplier details show confirmed purchases, including bills entered manually.
function SupplierInvoices({ row }) {
  const [params, setParams] = useState({ page: 1, page_size: 10 });
  const [result, setResult] = useState(null);
  const invoices = result?.data;
  const [failed, setFailed] = useState(false);
  const endpoint = ENDPOINTS.SUPPLIER_INVOICES(row.id);

  useEffect(() => {
    const controller = new AbortController();
    api.get(endpoint, { signal: controller.signal, params })
      .then(response => { if (!controller.signal.aborted) setResult(response.data); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [endpoint, params]);

  async function downloadInvoice(file) {
    const response = await api.get(endpoint + file.id + "/", { responseType: "blob" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(response.data);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  return <Stack spacing={3} mt={5}>
    <Text fontWeight="bold">Invoice history</Text>
    {failed ? <Alert status="error">Could not load invoices.</Alert> :
      !invoices && <Text>Loading invoices…</Text>}
    {invoices?.length === 0 && <Text>No purchases recorded.</Text>}
    {invoices?.map(invoice => (
      <Box key={invoice.id} borderWidth="1px" borderRadius="md" p={3}>
        <Flex align="center" gap={1} wrap="wrap">
          <Text fontWeight="semibold">{invoice.reference}</Text>
          {invoice.files.map((file, index) => (
            <DownloadButton key={file.id} onDownload={() => downloadInvoice(file)}
              label={`Download invoice ${invoice.reference} · File ${index + 1} · ${file.name}`} />
          ))}
          <Text>· {money(invoice.total)}</Text>
        </Flex>
        <Text fontSize="sm">{invoice.date} · {invoice.branch}</Text>
        {!invoice.files.length && <Text fontSize="sm">No original attached</Text>}
      </Box>
    ))}
    {result && <Pagination page={result.page} count={result.count} pageSize={result.page_size}
      onChange={(page, page_size) => {
        setFailed(false);
        setResult(null);
        setParams({ page, page_size });
      }} />}
  </Stack>;
}
