import ContactLink from "../../shared/records/ContactLink";
import { useCallback, useState } from "react";
import { Alert, Button, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { AppModal, TextArea, TextInput } from "../../../components/common";
import useAuth from "../../../hooks/useAuth";
import RecordList from "../../shared/records/RecordList";
import { errorText } from "../../shared/records/errorText";
import { retailerPages } from "../navigation/retailerPages";
import { changeBranchStatus, loadBranches, saveBranch } from "./branchApi";

const fields = [
  { key: "name", label: "Branch name", maxLength: 255, required: true },
  { key: "phone", label: "Phone", type: "tel", maxLength: 15, required: true },
  { key: "email", label: "Email", type: "email", maxLength: 254 },
  { key: "license_number", label: "License number", maxLength: 100 },
  { key: "gst_number", label: "GST number", maxLength: 50 },
];

const branch = {
  singular: "Branch",
  title: "Branches",
  fields: [{ key: "code", label: "Branch code" }, ...fields, { key: "address", label: "Address" }],
  renderers: {
    phone: row => <ContactLink type="phone" value={row.phone} />,
    email: row => <ContactLink type="email" value={row.email} />,
  },
  columns: { name: "Branch", code: "Code", phone: "Phone", email: "Email", address: "Address" },
};

function BranchForm({ row, onClose, onSaved }) {
  const { user } = useAuth();
  const { branding } = useOutletContext();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      const saved = await saveBranch(row.id, form);
      if (saved.id === user.branch) branding.setBranchName(saved.name);
      onSaved();
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  }

  return (
    <AppModal isOpen size="2xl" title={row.id ? "Edit Branch" : "Add Branch"}
      onClose={saving ? () => {} : onClose}
      footer={<>
        <Button variant="ghost" onClick={onClose} isDisabled={saving}>Cancel</Button>
        <Button type="submit" form="branch-form" isLoading={saving} colorScheme="teal">
          {row.id ? "Save changes" : "Add Branch"}
        </Button>
      </>}>
      <Stack as="form" id="branch-form" onSubmit={submit} spacing={4}>
        <Text fontSize="sm">{row.id ? "Branch code " + row.code : "A branch code will be assigned automatically."}</Text>
        <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
          {fields.map(({ key, label, type, required, maxLength }) => (
            <TextInput key={key} label={label} name={key} defaultValue={row[key] ?? ""}
              type={type} isRequired={required} maxLength={maxLength} />
          ))}
        </SimpleGrid>
        <TextArea name="address" label="Branch address" defaultValue={row.address ?? ""} isRequired rows={3} />
        {error && <Alert status="error" role="alert">{error}</Alert>}
      </Stack>
    </AppModal>
  );
}

export default function Branches() {
  const navigate = useNavigate();
  const [usage, setUsage] = useState("");
  const load = useCallback(async signal => {
    const { data, max_branches: limit } = await loadBranches(signal);
    if (!signal.aborted && limit != null) {
      const count = data.filter(row => !row.deleted_at).length;
      setUsage(limit === 0 ? "Unlimited branches" :
        `${count} of ${limit} branch slots used${count >= limit ? " · Plan limit reached" : ""}`);
    }
    return data;
  }, []);
  return (
    <RecordList section="branches" item={branch} icon={retailerPages.branches.icon}
      onView={row => navigate(retailerPages.branches.path + "/" + row.id)}
      subtitle={usage || "Manage branch locations, contact details and licenses."}
      loadRows={load} changeActive={changeBranchStatus} Editor={BranchForm} />
  );
}
