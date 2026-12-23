import { readCollection } from "../../../api/collection.js";
import { useEffect, useState } from "react";
import { Alert, Button, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { AppModal, PasswordInput, SelectInput, TextInput } from "../../../components/common";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import RecordList from "../../shared/records/RecordList";
import ContactLink from "../../shared/records/ContactLink";
import { errorText } from "../../shared/records/errorText";
import { loadBranches } from "../branch-management/branchApi";
import { userMenu } from "./menu";

const roles = {
  admin: "Branch Admin", store_manager: "Store Manager", pharmacist: "Pharmacist",
  cashier: "Cashier", staff: "Staff",
};
const columns = { name: "Username", roleLabel: "Role", branch_name: "Branch", phone: "Phone", email: "Email" };
const item = {
  title: "Users", singular: "User", columns,
  fields: Object.entries(columns).map(([key, label]) => ({ key, label })),
  renderers: {
    phone: row => <ContactLink type="phone" value={row.phone} />,
    email: row => <ContactLink type="email" value={row.email} />,
  },
};

async function loadUsers(signal) {
  const rows = await readCollection(api, ENDPOINTS.USERS_FILTER, signal);
  return rows.map(row => ({
    ...row, name: row.username, roleLabel: row.role === "superadmin" ? "Retailer Admin" : roles[row.role] || row.role,
  }));
}

function changeActive(row) {
  return api.patch(row.is_active ? ENDPOINTS.DEACTIVATE_USER(row.id) : ENDPOINTS.REACTIVATE_USER(row.id));
}

function UserForm({ row, onClose, onSaved }) {
  const [branches, setBranches] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const title = row.id ? "Edit User" : "Add User";
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    loadBranches(signal).then(({ data }) => {
      if (!signal.aborted) setBranches(data.filter(b => b.is_active && !b.deleted_at));
    }).catch(err => {
      if (!signal.aborted) setError(errorText(err));
    });
    return () => controller.abort();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const payload = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setError("");
    try {
      if (row.id) await api.patch(ENDPOINTS.UPDATE_USER(row.id), payload);
      else await api.post(ENDPOINTS.CREATE_STAFF, payload);
      onSaved();
    } catch (err) {
      setSaving(false);
      setError(errorText(err));
    }
  }

  return (
    <AppModal isOpen size="2xl" title={title} onClose={saving ? () => {} : onClose}
      footer={<>
        <Button variant="ghost" onClick={onClose} isDisabled={saving}>Cancel</Button>
        <Button type="submit" form="user-form" colorScheme="teal" isLoading={saving} isDisabled={!branches?.length}>
          {row.id ? "Save changes" : title}
        </Button>
      </>}>
      <Stack as="form" id="user-form" onSubmit={submit} spacing={4}>
        <Text fontSize="sm">{row.id ? "Changing role or branch signs this user out on all devices."
          : "Choose a starting password with at least 8 characters. Share it securely with the user."}</Text>
        <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
          <TextInput label="Username" name="username" defaultValue={row.username} isDisabled={!!row.id} isRequired maxLength={150} />
          <TextInput label="Email" name="email" type="email" defaultValue={row.email} isDisabled={!!row.id} isRequired maxLength={254} />
          <SelectInput name="role" label="Role" defaultValue={row.role || "staff"} isRequired>
            {Object.entries(roles).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </SelectInput>
          <SelectInput key={branches ? "ready" : "loading"} name="branch" label="Branch" defaultValue={row.branch ?? ""} isRequired>
            <option value="">{branches ? "Select branch" : "Loading…"}</option>
            {branches?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </SelectInput>
          <TextInput name="phone" label="Phone" type="tel" maxLength={15} defaultValue={row.phone || ""} />
          {!row.id && <PasswordInput name="password" label="Password" autoComplete="new-password" minLength={8} isRequired />}
        </SimpleGrid>
        {branches?.length === 0 && <Alert status="warning">An active branch is required.</Alert>}
        {error && <Alert status="error">{error}</Alert>}
      </Stack>
    </AppModal>
  );
}

export default function Users() {
  return <RecordList section="users" item={item} icon={userMenu[0].icon} loadRows={loadUsers}
    subtitle="Manage staff accounts, branch assignments and roles." Editor={UserForm}
    canManage={row => Object.hasOwn(roles, row.role)} changeActive={changeActive} />;
}
