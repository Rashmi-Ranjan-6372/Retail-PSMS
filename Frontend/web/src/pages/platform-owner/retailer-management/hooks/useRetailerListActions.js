import { useState } from "react";
import { useToast } from "@chakra-ui/react";
import {
  createRetailer,
  deactivateRetailer,
  reactivateRetailer,
} from "../../../../services/platform-owner/retailerAPI";

const exportColumns = [
  ["Retailer", "name"],
  ["Owner", "owner_name"],
  ["Mobile", "mobile"],
  ["Email", "email"],
  ["Subscription Plan", "plan_name"],
  ["Subscription Status", "subscription_status"],
  ["Users", "current_users"],
  ["Branches", "current_branches"],
  ["Status", "is_active"],
  ["Created At", "created_at"],
];

const escapeCsvValue = (value) => {
  let text = String(value ?? "");
  if (/^[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
};

const getImportErrorMessage = (error) => {
  const responseData = error?.response?.data;
  const fieldErrors = responseData?.errors;
  return (
    responseData?.message ||
    responseData?.error ||
    (fieldErrors
      ? Object.entries(fieldErrors)
          .map(([field, messages]) => {
            const detail = Array.isArray(messages) ? messages.join(", ") : messages;
            return `${field}: ${detail}`;
          })
          .join("; ")
      : "Unable to create retailer.")
  );
};

const useRetailerListActions = ({ retailers, refreshRetailers }) => {
  const toast = useToast();
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pendingStatusChange, setPendingStatusChange] = useState(null);
  const [statusChangeLoading, setStatusChangeLoading] = useState(false);

  const handleExport = () => {
    const csvRows = [
      exportColumns.map(([label]) => escapeCsvValue(label)).join(","),
      ...retailers.map((retailer) =>
        exportColumns
          .map(([, key]) => {
            const value =
              key === "is_active"
                ? retailer[key] ? "Active" : "Inactive"
                : retailer[key];
            return escapeCsvValue(value);
          })
          .join(","),
      ),
    ];
    const blob = new Blob([`\uFEFF${csvRows.join("\r\n")}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `retailers-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImport = async (rows) => {
    setImporting(true);
    const failures = [];
    let importedCount = 0;

    try {
      for (const row of rows) {
        try {
          await createRetailer(row.data);
          importedCount += 1;
        } catch (error) {
          failures.push(`Row ${row.rowNumber}: ${getImportErrorMessage(error)}`);
        }
      }

      await refreshRetailers();
      setIsImportOpen(false);
      const hasFailures = failures.length > 0;
      toast({
        position: "top-right",
        title: hasFailures
          ? importedCount > 0
            ? "Retailer import completed with errors"
            : "Retailer import failed"
          : "Retailers imported successfully",
        description: [
          `${importedCount} retailer(s) imported.`,
          ...failures.slice(0, 3),
          failures.length > 3 ? `${failures.length - 3} more row(s) failed.` : "",
        ].filter(Boolean).join(" "),
        status: hasFailures
          ? importedCount > 0 ? "warning" : "error"
          : "success",
        duration: 6000,
        isClosable: true,
      });
    } finally {
      setImporting(false);
    }
  };

  const handleDeactivate = (retailer) =>
    setPendingStatusChange({ retailer, action: "deactivate" });
  const handleReactivate = (retailer) =>
    setPendingStatusChange({ retailer, action: "reactivate" });

  const handleConfirmStatusChange = async () => {
    if (!pendingStatusChange) return;
    const { retailer, action } = pendingStatusChange;
    const isReactivation = action === "reactivate";
    setStatusChangeLoading(true);
    try {
      if (isReactivation) await reactivateRetailer(retailer.id);
      else await deactivateRetailer(retailer.id);

      toast({
        position: "top-right",
        title: isReactivation ? "Retailer reactivated" : "Retailer deactivated",
        description: `${retailer.name} has been ${isReactivation ? "reactivated" : "deactivated"} successfully.`,
        status: "success",
        duration: 3000,
        isClosable: true,
      });
      await refreshRetailers();
      setPendingStatusChange(null);
    } catch (error) {
      toast({
        position: "top-right",
        title: isReactivation ? "Reactivation failed" : "Deactivation failed",
        description:
          error?.response?.data?.message ||
          error?.response?.data?.error ||
          `Unable to ${action} retailer.`,
        status: "error",
        duration: 4000,
        isClosable: true,
      });
    } finally {
      setStatusChangeLoading(false);
    }
  };

  return {
    isImportOpen,
    setIsImportOpen,
    importing,
    handleExport,
    handleImport,
    pendingStatusChange,
    setPendingStatusChange,
    statusChangeLoading,
    handleDeactivate,
    handleReactivate,
    handleConfirmStatusChange,
  };
};

export default useRetailerListActions;
