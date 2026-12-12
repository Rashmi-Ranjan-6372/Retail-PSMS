import { useState } from "react";
import { Alert, AlertIcon, Box, Button, SimpleGrid, VStack, useToast } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import PageHeader from "../../../../components/common/layout/PageHeader";
import FormCard from "../../../../components/common/cards/FormCard";
import { SelectInput, TextArea } from "../../../../components/common/inputs";
import { createBackup, getApiErrorMessage } from "../shared/backupApi";

const CreateBackup = () => {
  const toast = useToast();
  const [scope, setScope] = useState("database");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await createBackup({ backup_scope: scope, notes });
      toast({
        title: "Backup created",
        description: response.data?.data?.file_name || response.data?.message,
        status: "success",
        duration: 3500,
      });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to create a backup."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box>
      <PageHeader title="Create Backup" subtitle="Create a manual platform backup." mb={5}>
        <Button as={Link} to="/backups/history" size="sm" variant="outline">Backup history</Button>
      </PageHeader>
      <FormCard sx={{ w: "100%", p: { base: 5, md: 7 } }}>
        <Box as="form" onSubmit={handleSubmit}>
          <VStack align="stretch" spacing={5}>
            {error && <Alert status="error" borderRadius="md"><AlertIcon />{error}</Alert>}
            <SimpleGrid columns={{ base: 1, lg: 2 }} spacing={5} alignItems="start">
              <SelectInput label="Backup scope" value={scope} onChange={(event) => setScope(event.target.value)} isRequired>
                <option value="database">Database only</option>
                <option value="media">Media files only</option>
                <option value="full">Database and media</option>
              </SelectInput>
              <TextArea label="Notes (optional)" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={1000} />
            </SimpleGrid>
            <Button type="submit" colorScheme="teal" alignSelf="flex-start" isLoading={saving}>
              Create backup
            </Button>
          </VStack>
        </Box>
      </FormCard>
    </Box>
  );
};

export default CreateBackup;
