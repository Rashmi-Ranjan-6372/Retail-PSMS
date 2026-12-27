import { usePreference } from "../../../components/common/workspace/preferences";
import { responsiveForm, fieldGrid } from "../../../styles/components/forms";
import { AccentButton, OutlineButton } from "../../../components/common/buttons";
import { formButton } from "../../../styles/components/buttons";
import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Checkbox,
  Link,
  Grid,
  Stack,
} from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import { AppModal } from "../../../components/common/modal";
import {
  SelectInput,
  TextArea,
  TextInput,
} from "../../../components/common/inputs";
import { PackagingEditor } from "./Packaging";
import useAuth from "../../../hooks/useAuth";
import { catalog, initialValues, payload } from "./catalog";
import { errorText } from "../../shared/records/errorText";
import { list, save } from "./masterApi";

function Lookup({ field, input, choices }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    if (choices) return;
    list(field.source, true, controller.signal)
      .then(setRows)
      .catch((err) => {
        if (!controller.signal.aborted) setError(errorText(err));
      });
    return () => controller.abort();
  }, [field.source, choices]);
  const records = choices ?? rows;

  return (
    <Stack spacing={1}>
      <SelectInput {...input}>
        <option value="">{records ? "Select…" : "Loading…"}</option>
        {records?.map((row) => (
          <option key={row.id} value={row.id}>
            {[row.name, row.strength]
              .filter(Boolean)
              .join(" · ")}
          </option>
        ))}
      </SelectInput>
      {error && <Alert status="error">{error}</Alert>}
      {records?.length === 0 && field.source === "branches" && (
        <Alert status="warning">No active branches available.</Alert>
      )}
      {records?.length === 0 && field.source !== "branches" && (
        <Link
          as={RouterLink}
          color="teal.500"
          fontSize="sm"
          target={choices ? "_blank" : undefined}
          to={"/masters/" + field.source}
        >
          No active records. Open {catalog[field.source]?.title || "Branches"}
        </Link>
      )}
    </Stack>
  );
}

export default function MasterForm({ section, row, onClose, onSaved, lookupOptions, invoiceBranch }) {
  const { user } = useAuth();
  const { fields, singular } = catalog[section];
  const canDraft = !row.id && !invoiceBranch && !row.copied && !lookupOptions;
  const [draft, saveDraft, failed] = usePreference("draft:" + section, null, true);
  const [recovering, setRecovering] = useState(() => Boolean(canDraft && draft));
  const [packs, setPacks] = useState(row.variants ?? []);
  const [values, setValues] = useState(() => initialValues(fields, row));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [branch, setBranch] = useState("");
  const chooseBranch = section === "suppliers" && !user.branch && !row.id && !invoiceBranch;

  function change(changes) {
    if (canDraft) saveDraft({ values, packs, branch, ...changes });
    if (changes.values) setValues(changes.values);
    if (changes.packs) setPacks(changes.packs);
    if (changes.branch !== undefined) setBranch(changes.branch);
  }

  function discard() {
    setRecovering(false);
    saveDraft(null);
    setValues(initialValues(fields, row));
    setBranch("");
    setPacks([]);
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const data = payload(fields, values);
      if (section === "products") {
        const changes = packs.filter(pack => !row.variants?.includes(pack));
        if (changes.length) data.variants = changes;
      }
      if (chooseBranch) data.branches = [Number(branch)];
      if (invoiceBranch && section === "suppliers" && !row.id) {
        data.branches = [Number(invoiceBranch.id)];
        data.invoice_scan = invoiceBranch.scanId;
      }
      const response = await save(section, row.id, data);
      if (canDraft) saveDraft(null);
      onSaved(response.data?.data);
    } catch (err) {
      const errors = err.response?.data?.variants;
      if (Array.isArray(errors)) {
        const messages = errors.flatMap(item =>
          typeof item === "string" ? [item] : Object.values(item).flat(),
        );
        setError("Packaging: " + messages.join(" "));
      } else {
        setError(errorText(err));
      }
      setSaving(false);
    }
  }

  if (recovering) {
    return (
      <AppModal isOpen title={"Resume " + singular.toLowerCase() + " draft?"} onClose={onClose}
        footer={<>
          <OutlineButton sx={formButton} onClick={discard}>Discard draft</OutlineButton>
          <AccentButton sx={formButton} onClick={() => {
            change(draft);
            setRecovering(false);
          }}>Restore draft</AccentButton>
        </>}>
        An unfinished draft is saved in this tab. Close this window to keep it for later.
      </AppModal>
    );
  }

  return (
    <AppModal
      isOpen
      onClose={saving ? () => {} : onClose}
      size={fields.length > 3 ? "2xl" : "md"}
      title={`${row.id ? "Edit" : "Add"} ${singular}`}
      footer={
        <>
          <OutlineButton sx={formButton} isDisabled={saving} onClick={onClose}>
            Cancel
          </OutlineButton>
          <AccentButton sx={formButton}
            type="submit"
            form="master-editor"
            isLoading={saving}
          >
            {row.id ? "Save changes" : "Add " + singular}
          </AccentButton>
        </>
      }
    >
      <Stack sx={responsiveForm} as="form" id="master-editor" spacing={4} onSubmit={submit}>
        {canDraft && draft && <Alert status={failed ? "warning" : "info"} flexWrap="wrap" gap={2}>
          {failed ? "Draft storage unavailable." : "Draft saved in this tab."}
          <OutlineButton sx={formButton} type="button" onClick={discard}>Discard draft</OutlineButton>
        </Alert>}
        {row.copied && <Alert status="info">Review this copy and enter unique details before saving.</Alert>}
        {invoiceBranch && <Box fontWeight="semibold">Branch: {invoiceBranch.name}</Box>}
        <Grid {...fieldGrid}>
          {fields
            .filter((f) => !f.when || f.when(values))
            .map((field) => {
              const {
                key,
                label,
                type,
                required,
                options,
                maxLength,
                min,
                max,
                step,
              } = field;
              const input = {
                name: key,
                label,
                isRequired: required,
                value: values[key],
                onChange: (e) => {
                  const value =
                    type === "checkbox" ? e.target.checked : e.target.value;
                  change({ values: { ...values, [key]: value } });
                },
              };
              if (type === "checkbox")
                return (
                  <Checkbox
                    key={key}
                    colorScheme="teal"
                    isChecked={values[key]}
                    onChange={input.onChange}
                  >
                    {label}
                  </Checkbox>
                );
              if (type === "area")
                return (
                  <Box key={key} gridColumn="1 / -1">
                    <TextArea {...input} rows={2} />
                  </Box>
                );
              if (field.source)
                return <Lookup key={key} field={field} input={input} choices={lookupOptions?.[field.source]} />;
              if (options)
                return (
                  <SelectInput key={key} {...input}>
                    {options.map(([id, title]) => (
                      <option key={id} value={id}>
                        {title}
                      </option>
                    ))}
                  </SelectInput>
                );
              return (
                <TextInput
                  key={key}
                  {...input}
                  type={type}
                  maxLength={maxLength}
                  min={key === "end_date" ? values.start_date : min}
                  max={max}
                  step={step}
                />
              );
            })}
          {chooseBranch && (
            <Lookup
              field={{ source: "branches" }}
              input={{
                label: "Branch",
                isRequired: true,
                value: branch,
                onChange: (e) => change({ branch: e.target.value }),
              }}
            />
          )}
        </Grid>
        {section === "products" && (
          <PackagingEditor packs={packs} onChange={next => change({ packs: next })} />
        )}
        {error && (
          <Alert status="error" role="alert">
            {error}
          </Alert>
        )}
      </Stack>
    </AppModal>
  );
}
