import { useEffect, useState } from "react";
import { Alert, Box, Button, Checkbox, Link, SimpleGrid, Stack } from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import { AppModal } from "../../../components/common/modal";
import { SelectInput, TextArea, TextInput } from "../../../components/common/inputs";
import useAuth from "../../../hooks/useAuth";
import { catalog, initialValues, payload } from "./catalog";
import { errorText } from "../../shared/records/errorText";
import { list, save } from "./masterApi";

function Lookup({ field, input }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    list(field.source, true, controller.signal).then(setRows).catch(err => {
      if (!controller.signal.aborted) setError(errorText(err));
    });
    return () => controller.abort();
  }, [field.source]);

  return (
    <Stack spacing={1}>
      <SelectInput {...input}>
        <option value="">{rows ? "Select…" : "Loading…"}</option>
        {rows?.map(row => (
          <option key={row.id} value={row.id}>
            {[row.name, row.strength, row.manufacturer_name].filter(Boolean).join(" · ")}
          </option>
        ))}
      </SelectInput>
      {error && <Alert status="error">{error}</Alert>}
      {rows?.length === 0 && field.source === "branches" && <Alert status="warning">No active branches available.</Alert>}
      {rows?.length === 0 && field.source !== "branches" && (
        <Link as={RouterLink} color="teal.500" fontSize="sm" to={"/masters/" + field.source}>
          No active records. Open {catalog[field.source]?.title || "Branches"}
        </Link>
      )}
    </Stack>
  );
}

export default function MasterForm({ section, row, onClose, onSaved }) {
  const { user } = useAuth();
  const { fields, singular } = catalog[section];
  const [values, setValues] = useState(() => initialValues(fields, row));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [branch, setBranch] = useState("");
  const chooseBranch = section === "suppliers" && !user.branch && !row.id;

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const data = payload(fields, values);
      if (chooseBranch) data.branches = [Number(branch)];
      await save(section, row.id, data);
      onSaved();
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  }

  return (
    <AppModal isOpen onClose={saving ? () => {} : onClose} size={fields.length > 3 ? "2xl" : "md"}
      title={`${row.id ? "Edit" : "Add"} ${singular}`}
      footer={<>
        <Button variant="ghost" isDisabled={saving} onClick={onClose}>Cancel</Button>
        <Button type="submit" form="master-editor" colorScheme="teal" isLoading={saving}>
          {row.id ? "Save changes" : "Add " + singular}
        </Button>
      </>}>
      <Stack as="form" id="master-editor" spacing={4} onSubmit={submit}>
        <SimpleGrid columns={{ base: 1, md: fields.length > 3 ? 2 : 1 }} spacing={4}>
          {fields.filter(f => !f.when || f.when(values)).map(field => {
            const { key, label, type, required, options, maxLength, min, max, step } = field;
            const input = {
              name: key, label, isRequired: required, value: values[key],
              onChange: e => {
                const value = type === "checkbox" ? e.target.checked : e.target.value;
                setValues(prev => ({ ...prev, [key]: value }));
              },
            };
            if (type === "checkbox") return (
              <Checkbox key={key} colorScheme="teal" isChecked={values[key]} onChange={input.onChange}>{label}</Checkbox>
            );
            if (type === "area") return <Box key={key} gridColumn="1 / -1"><TextArea {...input} rows={2} /></Box>;
            if (field.source) return <Lookup key={key} field={field} input={input} />;
            if (options) return (
              <SelectInput key={key} {...input}>
                {options.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
              </SelectInput>
            );
            return <TextInput key={key} {...input} type={type} maxLength={maxLength}
              min={key === "end_date" ? values.start_date : min} max={max} step={step} />;
          })}
          {chooseBranch && <Lookup field={{ source: "branches" }} input={{
            label: "Branch", isRequired: true, value: branch, onChange: e => setBranch(e.target.value),
          }} />}
        </SimpleGrid>
        {error && <Alert status="error" role="alert">{error}</Alert>}
      </Stack>
    </AppModal>
  );
}
