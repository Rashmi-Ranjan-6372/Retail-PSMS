import ResponsiveModalContent from "../../../../../components/common/modal/ResponsiveModalContent";
import { useRef, useState } from "react";
import {
  Alert,
  AlertIcon,
  Box,
  Button,
  HStack,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Text,
  VStack,
} from "@chakra-ui/react";
import { FaFileCsv, FaUpload } from "react-icons/fa";
import { colors } from "../../../../../styles/common/colors";
import {
  modalOverlay,
  modalHeader,
  modalBody,
  modalFooter,
  modalCloseButton,
} from "../../../../../styles/components/modal";
import {
  downloadRetailerCsvTemplate,
  parseRetailerCsv,
} from "../utils/retailerCsv";

const RetailerImportModal = ({
  isOpen,
  onClose,
  onImport,
  importing = false,
}) => {
  const fileInputRef = useRef(null);
  const [fileName, setFileName] = useState("");
  const [validRows, setValidRows] = useState([]);
  const [errors, setErrors] = useState([]);
  const [parseError, setParseError] = useState("");

  const reset = () => {
    setFileName("");
    setValidRows([]);
    setErrors([]);
    setParseError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleClose = () => {
    if (importing) return;
    reset();
    onClose();
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";

    setFileName(file.name);
    setValidRows([]);
    setErrors([]);
    setParseError("");

    try {
      const { records, errors: rowErrors } = parseRetailerCsv(await file.text());
      setValidRows(records);
      setErrors(rowErrors);
      if (!records.length && !rowErrors.length) {
        setParseError("No retailer records were found in this file.");
      }
    } catch (error) {
      setParseError(error.message || "Could not read this CSV file.");
    }
  };

  const handleImportClick = async () => {
    await onImport(validRows);
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} size="xl" isCentered scrollBehavior="inside">
      <ModalOverlay sx={modalOverlay} />
      <ResponsiveModalContent>
        <ModalHeader sx={modalHeader}>Import Retailers</ModalHeader>
        <ModalCloseButton sx={modalCloseButton} isDisabled={importing} />
        <ModalBody sx={modalBody}>
          <VStack align="stretch" spacing={4}>
            <Text color={colors.textSecondary} fontSize="sm">
              Choose a CSV file with retailer, branch, and subscription details.
            </Text>

            <HStack justify="space-between" wrap="wrap" gap={3}>
              <Button
                leftIcon={<FaUpload />}
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                isDisabled={importing}
              >
                Choose CSV
              </Button>
              <Button variant="link" onClick={downloadRetailerCsvTemplate}>
                Download CSV template
              </Button>
              <input
                ref={fileInputRef}
                hidden
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
              />
            </HStack>

            {fileName && (
              <Text fontSize="sm" fontWeight="600">
                Selected: {fileName}
              </Text>
            )}

            {parseError && (
              <Alert status="error" borderRadius="md">
                <AlertIcon />
                {parseError}
              </Alert>
            )}

            {validRows.length > 0 && (
              <Alert
                status={errors.length ? "warning" : "success"}
                borderRadius="md"
              >
                <AlertIcon />
                {validRows.length} valid retailer row(s) ready to import
                {errors.length
                  ? `; ${errors.length} row(s) will be skipped.`
                  : "."}
              </Alert>
            )}

            {errors.length > 0 && (
              <Box
                maxH="160px"
                overflowY="auto"
                borderWidth="1px"
                borderRadius="md"
                p={3}
              >
                <VStack align="stretch" spacing={1}>
                  {errors.map((error) => (
                    <Text key={error} fontSize="sm" color="red.600">
                      {error}
                    </Text>
                  ))}
                </VStack>
              </Box>
            )}
          </VStack>
        </ModalBody>
        <ModalFooter sx={modalFooter}>
          <Button variant="ghost" onClick={handleClose} isDisabled={importing}>
            Cancel
          </Button>
          <Button
            colorScheme="teal"
            leftIcon={<FaFileCsv />}
            onClick={handleImportClick}
            isLoading={importing}
            loadingText="Importing..."
            isDisabled={!validRows.length || importing}
          >
            Import {validRows.length || ""} Retailers
          </Button>
        </ModalFooter>
      </ResponsiveModalContent>
    </Modal>
  );
};

export default RetailerImportModal;
